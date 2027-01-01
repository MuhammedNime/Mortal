export const ROM_SIZE = 10_485_760; // 10 MiB
export const MAX_SAVE_SIZE = 67_108_864; // 64 MiB

export const GAMEPAD_PREF_KEYS = [
  'gamepadUp',
  'gamepadDown',
  'gamepadLeft',
  'gamepadRight',
  'gamepadA',
  'gamepadB',
  'gamepadC',
  'gamepadX',
  'gamepadY',
  'gamepadZ',
  'gamepadL1',
  'gamepadR1',
  'gamepadStart',
] as const;

export type GamepadPrefKey = (typeof GAMEPAD_PREF_KEYS)[number];

/**
 * Standard W3C Gamepad API button indices approximating the Android KeyEvent defaults:
 * Up(12), Down(13), Left(14), Right(15), A(0), B(1), C(7/RT fallback),
 * X(2), Y(3), Z(5/RB or 4), L1(4), R1(5), Start(9).
 * Mode/Guide button is index 16 and reserved for menu navigation.
 */
export const GAMEPAD_MODE_BUTTON_INDEX = 16;

export const GAMEPAD_DEFAULT_CODES: readonly number[] = [
  12, // Up
  13, // Down
  14, // Left
  15, // Right
  0,  // A
  1,  // B
  7,  // C
  2,  // X
  3,  // Y
  6,  // Z
  4,  // L1
  5,  // R1
  9,  // Start
];

export const GAMEPAD_ACTION_BITS: readonly number[] = [
  16,   // Up
  32,   // Down
  64,   // Left
  128,  // Right
  2,    // A
  1,    // B
  256,  // C
  1024, // X
  512,  // Y
  2048, // Z
  4096, // L1 (uses 2048 | hardwareFacing)
  4096, // R1 (uses 2048 | hardwareFacing)
  8,    // Start
];

export const DEFAULT_PAD_X: readonly number[] = [
  0.145, 0.942, 0.854, 0.766, 0.942, 0.854, 0.766,
  0.5, 0.063, 0.937, 0.5, 0.675, 0.676, 0.5,
];

export const DEFAULT_PAD_Y: readonly number[] = [
  0.705, 0.765, 0.81, 0.84, 0.57, 0.615, 0.645,
  0.89, 0.115, 0.115, 0.1, 0.81, 0.61, 0.32,
];

export const PAD_BUTTON_BITS: readonly number[] = [
  0, 256, 1, 2, 2048, 512, 1024, 8, 0, 0, 0, 1056, 0, 0,
];

export const OPACITY_STEPS: readonly number[] = [0.3, 0.5, 0.65, 0.82, 1.0];

export const CHEAT_LABELS = {
  ar: [
    'طاقة لا تنتهي',
    'الخصم يسقط بضربة',
    'وقت لا ينتهي',
    'ركض لا ينتهي',
    'فترة فنش مفتوحة',
    'فنش ١ تلقائي',
  ],
  en: [
    'Infinite health',
    'One-hit opponent',
    'Infinite time',
    'Infinite run',
    'Unlimited finish time',
    'Automatic Fatality 1',
  ],
} as const;

export const FINISH_LABELS = {
  ar: [
    'فنش ١',
    'فنش ٢',
    'الحيواني',
    'الصداقة',
    'الطفولة',
    'بروتالتي',
    'ميرسي • الرحمة',
    'فنش الحلبة',
    'فنش ٣',
    'فنش ٤',
  ],
  en: [
    'Fatality 1',
    'Fatality 2',
    'Animality',
    'Friendship',
    'Babality',
    'Brutality',
    'Mercy',
    'Stage fatality',
    'Fatality 3',
    'Fatality 4',
  ],
} as const;

export const VAULT_MODES = [
  { id: -1, ar: 'القائمة المفتوحة • الأسرار والأكواد', en: 'Unlocked main menu' },
  { id: 2, ar: 'اختبار الصوت والموسيقى', en: 'Sound test & music', hasNote: true },
  { id: -2, ar: 'المقدمة السينمائية', en: 'Opening sequence' },
  { id: 1, ar: 'خيارات اللعبة وعرض الأكواد', en: 'Options & code demo' },
  { id: 3, ar: 'الأسرار • الوقت وشاشة الفوز', en: 'Secrets • timer & win screen' },
  { id: 4, ar: 'أكواد الإنهاء والجوائز', en: 'Killer codes & prizes' },
] as const;

export type PageId =
  | 'home'
  | 'extras'
  | 'moves'
  | 'moveDetail'
  | 'cheats'
  | 'settings'
  | 'saves'
  | 'credits'
  | 'finishes'
  | 'game';

export interface SaveSlotMeta {
  lastModified: number;
  size: number;
}

export interface RomMeta {
  name: string;
  size: number;
  loadedAt: number;
}

export interface PadLayout {
  x: number[];
  y: number[];
  scale: number;
  opacity: number;
}

export type GamepadMappings = Record<GamepadPrefKey, number>;

export interface Preferences {
  ar: boolean;
  flags: number;
  mute: boolean;
  slot: number;
  volume: number;
  slotNames: [string, string, string];
  slotMeta: [SaveSlotMeta | null, SaveSlotMeta | null, SaveSlotMeta | null];
  romMeta: RomMeta | null;
  layout: PadLayout;
  gamepadMappings: GamepadMappings;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
