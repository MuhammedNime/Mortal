import {
  DEFAULT_PAD_X,
  DEFAULT_PAD_Y,
  GAMEPAD_DEFAULT_CODES,
  GAMEPAD_PREF_KEYS,
  type GamepadMappings,
  type PadLayout,
  type Preferences,
  type RomMeta,
  type SaveSlotMeta,
  clamp,
} from './constants';

const PREF_KEY = 'trilogy_arena_prefs_v1';
const DB_NAME = 'trilogy_arena_files_v1';
const STORE_NAME = 'blobs';
const ROM_KEY = 'classic5125.md';

function defaultMappings(): GamepadMappings {
  const mappings = {} as GamepadMappings;
  GAMEPAD_PREF_KEYS.forEach((key, idx) => {
    mappings[key] = GAMEPAD_DEFAULT_CODES[idx];
  });
  return mappings;
}

export function defaultLayout(): PadLayout {
  return {
    x: [...DEFAULT_PAD_X],
    y: [...DEFAULT_PAD_Y],
    scale: 1.0,
    opacity: 0.82,
  };
}

export function loadPreferences(): Preferences {
  const base: Preferences = {
    ar: true,
    flags: 0,
    mute: false,
    slot: 0,
    volume: 0.8,
    slotNames: ['', '', ''],
    slotMeta: [null, null, null],
    romMeta: null,
    layout: defaultLayout(),
    gamepadMappings: defaultMappings(),
  };

  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Preferences>;

    const x = Array.isArray(parsed.layout?.x) && parsed.layout.x.length === DEFAULT_PAD_X.length
      ? parsed.layout.x.map((v, i) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : DEFAULT_PAD_X[i]))
      : [...DEFAULT_PAD_X];
    const y = Array.isArray(parsed.layout?.y) && parsed.layout.y.length === DEFAULT_PAD_Y.length
      ? parsed.layout.y.map((v, i) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : DEFAULT_PAD_Y[i]))
      : [...DEFAULT_PAD_Y];

    const mappings = defaultMappings();
    if (parsed.gamepadMappings) {
      for (const key of GAMEPAD_PREF_KEYS) {
        const val = parsed.gamepadMappings[key];
        if (typeof val === 'number' && Number.isInteger(val) && val >= 0) {
          mappings[key] = val;
        }
      }
    }

    const slotNames: [string, string, string] = [
      typeof parsed.slotNames?.[0] === 'string' ? parsed.slotNames[0].slice(0, 32) : '',
      typeof parsed.slotNames?.[1] === 'string' ? parsed.slotNames[1].slice(0, 32) : '',
      typeof parsed.slotNames?.[2] === 'string' ? parsed.slotNames[2].slice(0, 32) : '',
    ];

    const parseMeta = (m: unknown): SaveSlotMeta | null => {
      if (m && typeof m === 'object' && 'lastModified' in m && 'size' in m) {
        const rec = m as { lastModified: unknown; size: unknown };
        if (typeof rec.lastModified === 'number' && typeof rec.size === 'number' && rec.size > 0) {
          return { lastModified: rec.lastModified, size: rec.size };
        }
      }
      return null;
    };

    const parseRom = (r: unknown): RomMeta | null => {
      if (r && typeof r === 'object' && 'name' in r && 'size' in r && 'loadedAt' in r) {
        const rec = r as { name: unknown; size: unknown; loadedAt: unknown };
        if (typeof rec.name === 'string' && typeof rec.size === 'number' && typeof rec.loadedAt === 'number') {
          return { name: rec.name, size: rec.size, loadedAt: rec.loadedAt };
        }
      }
      return null;
    };

    return {
      ar: typeof parsed.ar === 'boolean' ? parsed.ar : true,
      flags: typeof parsed.flags === 'number' ? parsed.flags | 0 : 0,
      mute: typeof parsed.mute === 'boolean' ? parsed.mute : false,
      slot: typeof parsed.slot === 'number' ? clamp(Math.floor(parsed.slot), 0, 2) : 0,
      volume: typeof parsed.volume === 'number' ? clamp(parsed.volume, 0, 1) : 0.8,
      slotNames,
      slotMeta: [
        parseMeta(parsed.slotMeta?.[0]),
        parseMeta(parsed.slotMeta?.[1]),
        parseMeta(parsed.slotMeta?.[2]),
      ],
      romMeta: parseRom(parsed.romMeta),
      layout: {
        x,
        y,
        scale: typeof parsed.layout?.scale === 'number' ? clamp(parsed.layout.scale, 0.65, 1.75) : 1.0,
        opacity: typeof parsed.layout?.opacity === 'number' ? clamp(parsed.layout.opacity, 0.3, 1.0) : 0.82,
      },
      gamepadMappings: mappings,
    };
  } catch {
    return base;
  }
}

export function savePreferences(prefs: Preferences): void {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function resetGamepadMappingsDefaults(): GamepadMappings {
  return defaultMappings();
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open IndexedDB'));
  });
}

async function putBlob(key: string, data: Blob): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(data, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to store file'));
    };
  });
}

async function getBlob(key: string): Promise<Blob | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      db.close();
      resolve(req.result instanceof Blob ? req.result : null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error ?? new Error('Failed to read file'));
    };
  });
}

export async function storeRomFile(file: File): Promise<RomMeta> {
  await putBlob(ROM_KEY, file);
  return {
    name: file.name,
    size: file.size,
    loadedAt: Date.now(),
  };
}

export async function storeSlotBlob(slotIndex: number, blob: Blob): Promise<SaveSlotMeta> {
  await putBlob(`classic-slot${slotIndex}`, blob);
  return {
    lastModified: Date.now(),
    size: blob.size,
  };
}

export async function loadSlotBlob(slotIndex: number): Promise<Blob | null> {
  return getBlob(`classic-slot${slotIndex}`);
}
