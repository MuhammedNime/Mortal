import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AudioEngine } from './audio';
import { ControllerPad } from './components/ControllerPad';
import { GameScreen } from './components/GameScreen';
import { MenuButton, MenuNote, MenuShell } from './components/MenuShell';
import { ModalDialog } from './components/ModalDialog';
import {
  CHEAT_LABELS,
  FINISH_LABELS,
  GAMEPAD_ACTION_BITS,
  GAMEPAD_MODE_BUTTON_INDEX,
  GAMEPAD_PREF_KEYS,
  MAX_SAVE_SIZE,
  OPACITY_STEPS,
  ROM_SIZE,
  VAULT_MODES,
  type PageId,
  type Preferences,
  clamp,
} from './constants';
import { parseMovesText, type MoveSection } from './movesParser';
import {
  defaultLayout,
  loadPreferences,
  loadSlotBlob,
  resetGamepadMappingsDefaults,
  savePreferences,
  storeRomFile,
  storeSlotBlob,
} from './storage';

const KEYBOARD_BITS: Record<string, number> = {
  ArrowUp: 16,
  KeyW: 16,
  ArrowDown: 32,
  KeyS: 32,
  ArrowLeft: 64,
  KeyA: 64,
  ArrowRight: 128,
  KeyD: 128,
  KeyZ: 2,
  KeyJ: 2,
  KeyX: 1,
  KeyK: 1,
  KeyC: 256,
  KeyL: 256,
  KeyQ: 1024,
  KeyU: 1024,
  KeyE: 512,
  KeyI: 512,
  KeyR: 2048,
  KeyO: 2048,
  Enter: 8,
};

export const App: React.FC = () => {
  const [prefs, setPrefs] = useState<Preferences>(() => loadPreferences());
  const [page, setPage] = useState<PageId>('home');
  const [started, setStarted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [importingRom, setImportingRom] = useState(false);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [startupDiagnostic, setStartupDiagnostic] = useState<string | null>(null);

  const [launchMode, setLaunchMode] = useState(0);
  const [lastFinishAction, setLastFinishAction] = useState<number | null>(null);
  const [touchMask, setTouchMask] = useState(0);
  const [hardwareMask, setHardwareMask] = useState(0);
  const [keyboardMask, setKeyboardMask] = useState(0);
  const [finishMoveActive, setFinishMoveActive] = useState(false);

  const [moves, setMoves] = useState<MoveSection[]>([]);
  const [movesLoaded, setMovesLoaded] = useState(false);
  const [movesError, setMovesError] = useState(false);
  const [moveQuery, setMoveQuery] = useState('');
  const [selectedFighter, setSelectedFighter] = useState<MoveSection | null>(null);

  const [licenseText, setLicenseText] = useState('');
  const [licenseError, setLicenseError] = useState(false);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');

  const [replaceSaveModal, setReplaceSaveModal] = useState<{ file: File; slotIndex: number } | null>(null);

  const [remapModalOpen, setRemapModalOpen] = useState(false);
  const [captureGamepadAction, setCaptureGamepadAction] = useState<number>(-1);
  const prevGamepadButtonsRef = useRef<Map<number, boolean>>(new Map());
  const hardwareFacingRef = useRef<number>(64);
  const finishTimerRef = useRef<number | null>(null);

  const romInputRef = useRef<HTMLInputElement | null>(null);
  const saveInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSaveSlotRef = useRef<number>(0);

  const audioRef = useRef<AudioEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new AudioEngine();
  }

  const ar = prefs.ar;
  const l = useCallback((arabic: string, english: string) => (ar ? arabic : english), [ar]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  // Sync document language, direction, and persist preferences
  useEffect(() => {
    document.documentElement.lang = ar ? 'ar' : 'en';
    document.documentElement.dir = ar ? 'rtl' : 'ltr';
    savePreferences(prefs);
    audioRef.current?.configure(prefs.mute, prefs.volume);
  }, [prefs, ar]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      audioRef.current?.dispose();
    };
  }, []);

  const updatePrefs = useCallback((updater: (prev: Preferences) => Preferences) => {
    setPrefs((prev) => updater(prev));
  }, []);

  const clearInput = useCallback(() => {
    setTouchMask(0);
    setHardwareMask(0);
    setKeyboardMask(0);
  }, []);

  const defaultSlotName = useCallback(
    (index: number) => l(`خانة ${index + 1}`, `Slot ${index + 1}`),
    [l],
  );

  const getSlotName = useCallback(
    (index: number) => {
      const custom = prefs.slotNames[index]?.trim();
      return custom ? custom : defaultSlotName(index);
    },
    [prefs.slotNames, defaultSlotName],
  );

  const gamepadActionNames = useMemo(
    () => [
      l('اتجاه أعلى', 'Up'),
      l('اتجاه أسفل', 'Down'),
      l('اتجاه يسار', 'Left'),
      l('اتجاه يمين', 'Right'),
      'A',
      'B',
      'C',
      'X',
      'Y',
      'Z',
      'L1',
      'R1',
      l('بدء', 'Start'),
    ],
    [l],
  );

  const combinedMask = touchMask | hardwareMask | keyboardMask;
  const finishAvailable = started && (prefs.flags & 16) !== 0;

  // Fetch /assets/moves lazily when entering move guide
  useEffect(() => {
    if (page !== 'moves' || movesLoaded) return;
    let cancelled = false;
    fetch('/assets/moves')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (cancelled) return;
        setMoves(parseMovesText(text));
        setMovesError(false);
        setMovesLoaded(true);
      })
      .catch(() => {
        if (cancelled) return;
        setMovesError(true);
        setMovesLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [page, movesLoaded]);

  // Fetch /assets/LICENSE.txt lazily when entering credits
  useEffect(() => {
    if (page !== 'credits' || licenseText || licenseError) return;
    let cancelled = false;
    fetch('/assets/LICENSE.txt')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!cancelled) setLicenseText(text);
      })
      .catch(() => {
        if (!cancelled) setLicenseError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [page, licenseText, licenseError]);

  const goHome = useCallback(() => {
    clearInput();
    setEditing(false);
    setPage('home');
  }, [clearInput]);

  const goPlay = useCallback(() => {
    clearInput();
    setStarted(true);
    setPage('game');
    audioRef.current?.playFeedbackTone(440, 0.05);
  }, [clearInput]);

  const launchModeView = useCallback(
    (modeId: number) => {
      setLaunchMode(modeId);
      setLastFinishAction(null);
      goPlay();
    },
    [goPlay],
  );

  const saveLayoutAndReturn = useCallback(() => {
    setEditing(false);
    setPage('settings');
    showToast(l('تم حفظ توزيع الأزرار', 'Control layout saved'));
  }, [l, showToast]);

  // Keyboard bindings & Escape navigation mirroring onBackPressed()
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (renameModalOpen) {
          setRenameModalOpen(false);
          return;
        }
        if (replaceSaveModal) {
          setReplaceSaveModal(null);
          return;
        }
        if (remapModalOpen) {
          setRemapModalOpen(false);
          setCaptureGamepadAction(-1);
          return;
        }
        if (editing) {
          saveLayoutAndReturn();
          return;
        }
        if (page === 'moveDetail') {
          setPage('moves');
          return;
        }
        if (page !== 'home') {
          goHome();
        } else if (started) {
          goPlay();
        }
        return;
      }

      if (page !== 'game' || editing) return;
      const bit = KEYBOARD_BITS[e.code];
      if (!bit) return;
      e.preventDefault();
      if ((bit & 64) !== 0) hardwareFacingRef.current = 64;
      else if ((bit & 128) !== 0) hardwareFacingRef.current = 128;
      setKeyboardMask((prev) => prev | bit);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const bit = KEYBOARD_BITS[e.code];
      if (!bit) return;
      setKeyboardMask((prev) => prev & ~bit);
    };

    const onBlur = () => clearInput();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [page, editing, started, renameModalOpen, replaceSaveModal, remapModalOpen, goHome, goPlay, saveLayoutAndReturn, clearInput]);

  // Web Gamepad API polling matching Arena.java dispatchKeyEvent / gamepadBits
  useEffect(() => {
    let rafId = 0;

    const poll = () => {
      const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
      let nextMask = 0;

      for (const gp of pads) {
        if (!gp) continue;
        gp.buttons.forEach((btn, idx) => {
          const key = gp.index * 1000 + idx;
          const wasPressed = prevGamepadButtonsRef.current.get(key) ?? false;
          const isPressed = btn.pressed;
          const justPressed = isPressed && !wasPressed;
          prevGamepadButtonsRef.current.set(key, isPressed);

          // Capture mode for gamepad remapping
          if (captureGamepadAction >= 0 && justPressed) {
            if (idx === GAMEPAD_MODE_BUTTON_INDEX) {
              showToast(l('زر القائمة محجوز للتنقل', 'The Mode button is reserved for menu navigation'));
              return;
            }
            const duplicateIdx = GAMEPAD_PREF_KEYS.findIndex(
              (prefKey, i) => i !== captureGamepadAction && prefs.gamepadMappings[prefKey] === idx,
            );
            if (duplicateIdx >= 0) {
              const existing = gamepadActionNames[duplicateIdx];
              showToast(
                l(`الزر مخصص مسبقاً لـ ${existing}`, `That button is already assigned to ${existing}`),
              );
              return;
            }
            const targetKey = GAMEPAD_PREF_KEYS[captureGamepadAction];
            updatePrefs((prev) => ({
              ...prev,
              gamepadMappings: { ...prev.gamepadMappings, [targetKey]: idx },
            }));
            const actionLabel = gamepadActionNames[captureGamepadAction];
            setCaptureGamepadAction(-1);
            setRemapModalOpen(false);
            showToast(l(`تم تخصيص ${actionLabel}`, `${actionLabel} was remapped`));
            return;
          }

          // Mode button toggles menu
          if (idx === GAMEPAD_MODE_BUTTON_INDEX && justPressed) {
            if (page === 'game') {
              goHome();
            } else {
              goPlay();
            }
            return;
          }

          if (page === 'game' && !editing && isPressed) {
            for (let i = 0; i < GAMEPAD_PREF_KEYS.length; i++) {
              if (prefs.gamepadMappings[GAMEPAD_PREF_KEYS[i]] === idx) {
                const bit =
                  i === 10 || i === 11
                    ? 2048 | hardwareFacingRef.current
                    : GAMEPAD_ACTION_BITS[i];
                if ((bit & 64) !== 0 && i !== 10 && i !== 11) hardwareFacingRef.current = 64;
                if ((bit & 128) !== 0 && i !== 10 && i !== 11) hardwareFacingRef.current = 128;
                nextMask |= bit;
              }
            }
          }
        });
      }

      if (page === 'game' && !editing) {
        setHardwareMask((prev) => (prev === nextMask ? prev : nextMask));
      }

      rafId = window.requestAnimationFrame(poll);
    };

    rafId = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(rafId);
  }, [page, editing, captureGamepadAction, prefs.gamepadMappings, gamepadActionNames, goHome, goPlay, l, showToast, updatePrefs]);

  // ROM selection & validation (exact 10 MiB check matching Arena.java)
  const handleRomSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportingRom(true);
    setStartupError(null);
    setStartupDiagnostic(null);

    try {
      if (file.size !== ROM_SIZE) {
        throw new Error(
          l(
            `حجم الملف غير متوقع (${file.size.toLocaleString()} بايت). المطلوب 10 MiB (${ROM_SIZE.toLocaleString()} بايت).`,
            `ROM has an unexpected size (${file.size.toLocaleString()} bytes). Expected 10 MiB (${ROM_SIZE.toLocaleString()} bytes).`,
          ),
        );
      }
      const meta = await storeRomFile(file);
      updatePrefs((prev) => ({ ...prev, romMeta: meta }));
      showToast(l('تم حفظ ملف اللعبة محلياً', 'Game file saved locally'));
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setStartupError(l('ما قدرنا نقرأ ملف اللعبة: ', 'Could not read the game file: ') + msg);
      setStartupDiagnostic(
        `Error: ${msg}\nFile: ${file.name} (${file.size} bytes)\nUser-Agent: ${navigator.userAgent}`,
      );
    } finally {
      setImportingRom(false);
    }
  };

  const copyStartupDiagnostics = async () => {
    const details =
      startupDiagnostic ??
      l('ما في تفاصيل خطأ متاحة حالياً.', 'No startup diagnostics are available yet.');
    try {
      await navigator.clipboard.writeText(details);
      showToast(l('تم نسخ تفاصيل التشغيل', 'Startup diagnostics copied'));
    } catch {
      showToast(l('تعذّر الوصول إلى الحافظة', 'Could not access the clipboard'));
    }
  };

  // Save slot operations matching Arena.java
  const quickSaveState = async (isSave: boolean) => {
    const slotIndex = prefs.slot;
    try {
      if (isSave) {
        const snapshot = new Blob(
          [
            JSON.stringify({
              format: 'umkt-web-state-v1',
              slot: slotIndex,
              name: getSlotName(slotIndex),
              flags: prefs.flags,
              launchMode,
              savedAt: new Date().toISOString(),
            }),
          ],
          { type: 'application/octet-stream' },
        );
        const meta = await storeSlotBlob(slotIndex, snapshot);
        updatePrefs((prev) => {
          const nextMeta: Preferences['slotMeta'] = [...prev.slotMeta];
          nextMeta[slotIndex] = meta;
          return { ...prev, slotMeta: nextMeta };
        });
        audioRef.current?.playFeedbackTone(660, 0.05);
        showToast(l('تم الحفظ', 'Saved'));
      } else {
        const existing = await loadSlotBlob(slotIndex);
        if (!existing || existing.size === 0) {
          showToast(l('تعذّرت العملية، تحقق من خانة الحفظ', 'Check save slot'));
          return;
        }
        try {
          const text = await existing.text();
          if (text.startsWith('{')) {
            const parsed = JSON.parse(text) as { format?: string; flags?: number; launchMode?: number };
            if (parsed.format === 'umkt-web-state-v1') {
              if (typeof parsed.flags === 'number') {
                updatePrefs((prev) => ({ ...prev, flags: parsed.flags! }));
              }
              if (typeof parsed.launchMode === 'number') {
                setLaunchMode(parsed.launchMode);
              }
            }
          }
        } catch {
          // Binary save state imported from Android/emulator
        }
        audioRef.current?.playFeedbackTone(520, 0.05);
        showToast(l('تمت الاستعادة', 'Restored'));
        goPlay();
      }
    } catch {
      showToast(l('تعذّرت العملية، تحقق من خانة الحفظ', 'Check save slot'));
    }
  };

  const commitSaveImport = async (file: File, targetSlot: number) => {
    try {
      if (file.size === 0) throw new Error('Empty file');
      if (file.size > MAX_SAVE_SIZE) throw new Error('Too large');
      const meta = await storeSlotBlob(targetSlot, file);
      updatePrefs((prev) => {
        const nextMeta: Preferences['slotMeta'] = [...prev.slotMeta];
        nextMeta[targetSlot] = meta;
        return { ...prev, slotMeta: nextMeta };
      });
      showToast(
        l(
          `تم استيراد الحفظ إلى ${getSlotName(targetSlot)}`,
          `Save imported to ${getSlotName(targetSlot)}`,
        ),
      );
    } catch {
      showToast(
        l(
          'تعذّر استيراد الحفظ؛ بقيت الخانة كما هي',
          'Could not import the save; the slot was left unchanged',
        ),
      );
    }
  };

  const handleSaveFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const targetSlot = pendingSaveSlotRef.current;
    if (file.size === 0 || file.size > MAX_SAVE_SIZE) {
      showToast(l('ما قدرنا نستورد ملف الحفظ', 'Could not import the save file'));
      return;
    }
    if (prefs.slotMeta[targetSlot]) {
      setReplaceSaveModal({ file, slotIndex: targetSlot });
    } else {
      void commitSaveImport(file, targetSlot);
    }
  };

  const handleExportSave = async () => {
    const slotIndex = prefs.slot;
    const blob = await loadSlotBlob(slotIndex);
    if (!blob || blob.size === 0) {
      showToast(l('الخانة المحددة فارغة', 'The selected slot is empty'));
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `classic-slot${slotIndex}.state`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(l(`تم تصدير ${getSlotName(slotIndex)}`, `Exported ${getSlotName(slotIndex)}`));
  };

  const openRenameDialog = () => {
    setRenameDraft(getSlotName(prefs.slot));
    setRenameModalOpen(true);
  };

  const saveSlotRename = () => {
    const trimmed = renameDraft.trim().slice(0, 32);
    updatePrefs((prev) => {
      const nextNames: [string, string, string] = [...prev.slotNames];
      nextNames[prev.slot] = trimmed;
      return { ...prev, slotNames: nextNames };
    });
    setRenameModalOpen(false);
  };

  const selectFinish = (index: number) => {
    setLastFinishAction(index);
    setFinishMoveActive(true);
    if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    finishTimerRef.current = window.setTimeout(() => {
      setFinishMoveActive(false);
      finishTimerRef.current = null;
    }, 1750);
    goPlay();
    audioRef.current?.playFeedbackTone(310, 0.08);
  };

  const handleExit = () => {
    clearInput();
    setStarted(false);
    setEditing(false);
    setLaunchMode(0);
    setLastFinishAction(null);
    setPage('home');
    showToast(l('تم إنهاء الجلسة الحالية', 'Current session closed'));
  };

  const filteredMoves = useMemo(() => {
    const q = moveQuery.trim().toLowerCase();
    if (!q) return moves;
    return moves.filter((m) => m.fighter.toLowerCase().includes(q));
  }, [moves, moveQuery]);

  const formatSlotTime = (timestamp: number) =>
    new Intl.DateTimeFormat(ar ? 'ar' : 'en-US', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(timestamp));

  const renderPage = () => {
    if (page === 'home') {
      return (
        <MenuShell title={'ULTIMATE MORTAL KOMBAT\nTRILOGY   •   2026'} ar={ar}>
          <MenuNote>
            {l(
              'إعداد و تطوير المهندس عصام العلوي',
              'Prepared and developed by Eng. Issam Al Alawi',
            )}
          </MenuNote>
          <MenuNote>
            {l(
              'تطوير وصيانة تعديلات أندرويد: محمد جمال نعمه',
              'Android modifications maintained by محمد جمال نعمه',
            )}
          </MenuNote>

          {started && (
            <MenuButton onClick={goPlay}>{l('متابعة القتال', 'Resume')}</MenuButton>
          )}

          <MenuButton onClick={() => launchModeView(0)}>
            {l('بدء اللعبة', 'Start game')}
          </MenuButton>
          <MenuButton onClick={() => setPage('extras')}>
            {l('الأسرار والمقاطع والموسيقى', 'Secrets, scenes & music')}
          </MenuButton>
          <MenuButton onClick={() => setPage('moves')}>
            {l('دليل حركات المقاتلين', 'Fighter move guide')}
          </MenuButton>
          <MenuButton onClick={() => setPage('cheats')}>
            {l('الغش والفنش التلقائي', 'Cheats & auto finish')}
          </MenuButton>
          <MenuButton onClick={() => setPage('settings')}>
            {l('الصوت والتحكم', 'Audio & controls')}
          </MenuButton>
          <MenuButton onClick={() => setPage('saves')}>
            {l('الحفظ والاستعادة', 'Save & restore')}
          </MenuButton>

          {importingRom ? (
            <MenuNote>
              {l('جارٍ نسخ ملف اللعبة إلى ذاكرة التطبيق…', 'Copying game file into app storage…')}
            </MenuNote>
          ) : (
            <>
              {!prefs.romMeta && (
                <MenuNote className="text-[#efdbbd]/85 text-[13px] pt-2">
                  {l(
                    'اختَر ملف لعبة تملكه (10 MiB) للتحقق منه محلياً.',
                    'Select a game file you own (10 MiB) to validate locally.',
                  )}
                </MenuNote>
              )}
              {startupError && (
                <>
                  <MenuNote className="text-[#ff9b9b] text-[14px]">{startupError}</MenuNote>
                  <MenuButton onClick={copyStartupDiagnostics}>
                    {l('نسخ تفاصيل الخطأ', 'Copy diagnostics')}
                  </MenuButton>
                </>
              )}
              <MenuButton onClick={() => romInputRef.current?.click()}>
                {prefs.romMeta
                  ? l(`ملف اللعبة: ${prefs.romMeta.name}`, `ROM: ${prefs.romMeta.name}`)
                  : l('اختيار ملف اللعبة', 'Choose game file')}
              </MenuButton>
            </>
          )}

          <MenuButton onClick={() => updatePrefs((p) => ({ ...p, ar: !p.ar }))}>
            {ar ? 'English' : 'العربية'}
          </MenuButton>
          <MenuButton onClick={() => setPage('credits')}>
            {l('الإهداء وفريق التطوير', 'Dedication & credits')}
          </MenuButton>
          <MenuButton onClick={handleExit}>{l('خروج', 'Exit')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'extras') {
      return (
        <MenuShell title={l('خزنة الأسرار', 'The vault')} ar={ar}>
          <MenuNote>
            {l(
              'هذه الاختصارات تعيد تشغيل اللعبة. احفظ مباراتك أولاً.',
              'These shortcuts restart the game. Save your match first.',
            )}
          </MenuNote>
          {VAULT_MODES.map((mode) => (
            <React.Fragment key={mode.id}>
              <MenuButton onClick={() => launchModeView(mode.id)}>
                {l(mode.ar, mode.en)}
              </MenuButton>
              {'hasNote' in mode && mode.hasNote && (
                <MenuNote className="text-[13px]">
                  {l(
                    'غيّر الرقم بالأسهم، واضغط A للتشغيل أو B لاستئناف الموسيقى. تشمل القائمة المؤثرات.',
                    'Choose a number with the arrows. A plays sound, B resumes music. Includes effects.',
                  )}
                </MenuNote>
              )}
            </React.Fragment>
          ))}
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'moves') {
      return (
        <MenuShell title={l('دليل حركات المقاتلين', 'Fighter move guide')} ar={ar}>
          {!movesLoaded ? (
            <MenuNote>{l('جارٍ تحميل الحركات…', 'Loading moves…')}</MenuNote>
          ) : movesError ? (
            <MenuNote>{l('ملف الحركات غير متوفر.', 'The moves file is not available.')}</MenuNote>
          ) : moves.length === 0 ? (
            <MenuNote>
              {l('ما لقينا حركات داخل الملف.', 'No fighter moves were found in the file.')}
            </MenuNote>
          ) : (
            <>
              <input
                type="search"
                value={moveQuery}
                onChange={(e) => setMoveQuery(e.target.value)}
                placeholder={l('ابحث عن مقاتل', 'Search fighters')}
                aria-label={l('بحث عن مقاتل', 'Search for a fighter')}
                className="w-full my-2 px-3 py-2.5 rounded-[7px] border border-[#b47739]/80 bg-[#0d141a] text-[#ffedd1] placeholder-[#efdbbd]/50 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#ffc46b]"
              />
              {filteredMoves.length === 0 ? (
                <MenuNote className="py-4">
                  {l('ما لقينا مقاتل بهالاسم.', 'No fighter matches that name.')}
                </MenuNote>
              ) : (
                <div className="flex flex-col">
                  {filteredMoves.map((entry) => (
                    <MenuButton
                      key={entry.fighter}
                      onClick={() => {
                        setSelectedFighter(entry);
                        setPage('moveDetail');
                      }}
                      className="text-[15px] min-h-[46px]"
                    >
                      {entry.fighter}
                    </MenuButton>
                  ))}
                </div>
              )}
            </>
          )}
          <MenuButton onClick={goHome} className="mt-3">
            {l('القائمة الرئيسية', 'Main menu')}
          </MenuButton>
        </MenuShell>
      );
    }

    if (page === 'moveDetail' && selectedFighter) {
      return (
        <MenuShell title={selectedFighter.fighter} ar={ar}>
          <pre
            dir="ltr"
            className="text-left text-white text-[15px] leading-relaxed whitespace-pre-wrap break-words bg-black/35 border border-[#b47739]/35 rounded-[7px] p-3.5 my-2 select-text font-mono"
          >
            {selectedFighter.moves}
          </pre>
          <MenuButton onClick={() => setPage('moves')}>
            {l('العودة للدليل', 'Back to guide')}
          </MenuButton>
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'cheats') {
      const labels = ar ? CHEAT_LABELS.ar : CHEAT_LABELS.en;
      return (
        <MenuShell title={l('خيارات القتال', 'Fight modifiers')} ar={ar}>
          {labels.map((label, i) => {
            const bit = 1 << i;
            const enabled = (prefs.flags & bit) > 0;
            return (
              <MenuButton
                key={label}
                onClick={() => updatePrefs((p) => ({ ...p, flags: p.flags ^ bit }))}
              >
                {`${enabled ? '◆  ' : '◇  '}${label}`}
              </MenuButton>
            );
          })}
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'saves') {
      return (
        <MenuShell title={l('خانات الحفظ', 'Save slots')} ar={ar}>
          <MenuNote>
            {l(
              'استورد ملف حفظ من نسخة متوافقة؛ الاستعادة تستخدم تنسيق المحاكي كما هو.',
              "Import a save from a compatible build; restore uses the emulator's existing state format.",
            )}
          </MenuNote>
          {[0, 1, 2].map((idx) => {
            const meta = prefs.slotMeta[idx];
            const detail = meta
              ? `  • ${formatSlotTime(meta.lastModified)}`
              : `  • ${l('فارغة', 'Empty')}`;
            return (
              <MenuButton
                key={idx}
                onClick={() => updatePrefs((p) => ({ ...p, slot: idx }))}
              >
                {`${prefs.slot === idx ? '◆ ' : ''}${getSlotName(idx)}${detail}`}
              </MenuButton>
            );
          })}
          {started && (
            <MenuButton onClick={() => void quickSaveState(true)}>
              {l('حفظ الآن', 'Save now')}
            </MenuButton>
          )}
          <MenuButton onClick={() => void quickSaveState(false)}>
            {l('استعادة', 'Restore')}
          </MenuButton>
          <MenuButton onClick={openRenameDialog}>
            {l('إعادة تسمية الخانة المحددة', 'Rename selected slot')}
          </MenuButton>
          <MenuButton
            onClick={() => {
              pendingSaveSlotRef.current = prefs.slot;
              saveInputRef.current?.click();
            }}
          >
            {l('استيراد ملف إلى الخانة المحددة', 'Import file into selected slot')}
          </MenuButton>
          <MenuButton onClick={() => void handleExportSave()}>
            {l('تصدير الخانة المحددة', 'Export selected slot')}
          </MenuButton>
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'settings') {
      const cycleVolume = () => {
        const next = prefs.volume >= 0.99 ? 0.0 : Math.min(1.0, prefs.volume + 0.2);
        updatePrefs((p) => ({ ...p, volume: Number(next.toFixed(2)) }));
      };

      const adjustScale = (delta: number) => {
        updatePrefs((p) => ({
          ...p,
          layout: {
            ...p.layout,
            scale: Number(clamp(p.layout.scale + delta, 0.65, 1.75).toFixed(2)),
          },
        }));
      };

      const cycleOpacity = () => {
        let nextIdx = 0;
        for (let i = 0; i < OPACITY_STEPS.length; i++) {
          if (prefs.layout.opacity < OPACITY_STEPS[i] - 0.01) {
            nextIdx = i;
            break;
          }
          nextIdx = (i + 1) % OPACITY_STEPS.length;
        }
        updatePrefs((p) => ({
          ...p,
          layout: { ...p.layout, opacity: OPACITY_STEPS[nextIdx] },
        }));
      };

      const highContrast = () => {
        updatePrefs((p) => ({
          ...p,
          layout: { ...p.layout, scale: 1.5, opacity: 1.0 },
        }));
        showToast(l('تم تفعيل الأزرار الكبيرة والواضحة', 'Large high-contrast controls enabled'));
      };

      const resetControls = () => {
        updatePrefs((p) => ({ ...p, layout: defaultLayout() }));
        showToast(l('تمت إعادة توزيع الأزرار الافتراضي', 'Control layout reset'));
      };

      const resetGamepad = () => {
        updatePrefs((p) => ({ ...p, gamepadMappings: resetGamepadMappingsDefaults() }));
        setCaptureGamepadAction(-1);
        showToast(l('رجعت أزرار يد التحكم للوضع الافتراضي', 'Gamepad mappings reset to default'));
      };

      return (
        <MenuShell title={l('الصوت والتحكم', 'Audio & controls')} ar={ar}>
          <MenuNote>
            {l(
              '↑✦ لكمة صاعدة • ↶ ركلة خلفية بحسب آخر اتجاه • يظهر الفنش عند الفوز',
              '↑✦ Uppercut • ↶ Back kick using last direction • Finish appears on victory',
            )}
          </MenuNote>
          <MenuNote>
            {l(
              'تقدر توصل يد تحكم USB أو Bluetooth.',
              'USB and Bluetooth gamepads are supported.',
            )}
          </MenuNote>

          <MenuButton onClick={() => updatePrefs((p) => ({ ...p, mute: !p.mute }))}>
            {prefs.mute ? l('الصوت متوقف', 'Sound off') : l('الصوت يعمل', 'Sound on')}
          </MenuButton>
          <MenuButton onClick={cycleVolume}>
            {`${l('مستوى الصوت: ', 'Volume: ')}${Math.round(prefs.volume * 100)}%`}
          </MenuButton>
          <MenuButton onClick={() => adjustScale(-0.1)}>
            {l('تصغير أزرار التحكم', 'Smaller controls')}
          </MenuButton>
          <MenuButton onClick={() => adjustScale(0.1)}>
            {l('تكبير أزرار التحكم', 'Larger controls')}
          </MenuButton>
          <MenuButton onClick={cycleOpacity}>
            {`${l('شفافية الأزرار: ', 'Button opacity: ')}${Math.round(prefs.layout.opacity * 100)}%`}
          </MenuButton>
          <MenuButton onClick={highContrast}>
            {l('أزرار كبيرة وواضحة', 'Large, high-contrast controls')}
          </MenuButton>
          <MenuButton
            onClick={() => {
              setEditing(true);
              setStarted(true);
              setPage('game');
            }}
          >
            {l('تغيير أماكن الأزرار', 'Move controls')}
          </MenuButton>
          <MenuButton onClick={resetControls}>
            {l('إعادة توزيع الأزرار الافتراضي', 'Reset layout')}
          </MenuButton>
          <MenuButton
            onClick={() => {
              setCaptureGamepadAction(-1);
              setRemapModalOpen(true);
            }}
          >
            {l('تخصيص أزرار يد التحكم', 'Remap gamepad buttons')}
          </MenuButton>
          <MenuButton onClick={resetGamepad}>
            {l('استعادة أزرار يد التحكم الافتراضية', 'Reset gamepad buttons')}
          </MenuButton>
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
        </MenuShell>
      );
    }

    if (page === 'credits') {
      return (
        <MenuShell title={l('إهداء', 'Dedication')} ar={ar}>
          <MenuNote>
            {l(
              'إعداد و تطوير المهندس عصام العلوي\n\nإلى كل من تقاسم مع صديق ذراع التحكّم، وحفظ حركات مقاتله المفضّل عن ظهر قلب. هذه التجربة هدية لجميع محبّي السلسلة الكلاسيكية، لتعود تلك الجولات من جديد.',
              'Android edition by Eng. Issam Al Alawi\nFor everyone who shared a controller with a friend and learned a favorite fighter’s moves by heart. This edition is dedicated to all fans of the classic series.',
            )}
          </MenuNote>
          <MenuNote>
            {l(
              'تطوير وصيانة تعديلات أندرويد: محمد جمال نعمه',
              'Android modifications maintained by محمد جمال نعمه',
            )}
          </MenuNote>
          <MenuNote>{'UMKT h23 • KABAL_MK\nGenesis Plus GX • Eke-Eke / Charles MacDonald'}</MenuNote>
          <MenuButton onClick={goHome}>{l('القائمة الرئيسية', 'Main menu')}</MenuButton>
          {licenseError ? (
            <MenuNote className="mt-3">
              {l('تعذّرت قراءة ملف الترخيص.', 'Could not read the license file.')}
            </MenuNote>
          ) : (
            <pre
              dir="ltr"
              className="mt-4 text-left text-[#cccccc] text-[12px] leading-relaxed whitespace-pre-wrap break-words font-mono select-text bg-black/30 p-3 rounded-[7px] border border-white/10"
            >
              {licenseText || l('جارٍ تحميل الترخيص…', 'Loading license…')}
            </pre>
          )}
        </MenuShell>
      );
    }

    if (page === 'finishes') {
      const labels = ar ? FINISH_LABELS.ar : FINISH_LABELS.en;
      return (
        <MenuShell title={l('اختر الفنش', 'Finish him')} ar={ar}>
          {labels.map((label, i) => (
            <MenuButton key={label} onClick={() => selectFinish(i)}>
              {label}
            </MenuButton>
          ))}
          <MenuButton onClick={goPlay}>{l('عودة', 'Back')}</MenuButton>
        </MenuShell>
      );
    }

    return null;
  };

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      {/* Hidden file inputs for ROM and Save State import */}
      <input
        ref={romInputRef}
        type="file"
        onChange={(e) => void handleRomSelected(e)}
        className="hidden"
      />
      <input
        ref={saveInputRef}
        type="file"
        onChange={handleSaveFileSelected}
        className="hidden"
      />

      {/* Base 4:3 game viewport */}
      <GameScreen
        ar={ar}
        romMeta={prefs.romMeta}
        mask={combinedMask}
        flags={prefs.flags}
        launchMode={launchMode}
        lastFinishAction={lastFinishAction}
        slotName={getSlotName(prefs.slot)}
        editing={editing}
      />

      {/* Editable touch controller pad */}
      <ControllerPad
        visible={page === 'game'}
        ar={ar}
        layout={prefs.layout}
        mask={combinedMask}
        finishAvailable={finishAvailable}
        finishMoveActive={finishMoveActive}
        editing={editing}
        onMaskChange={setTouchMask}
        onFacingChange={(left) => {
          hardwareFacingRef.current = left ? 64 : 128;
        }}
        onLayoutChange={(x, y) => {
          updatePrefs((prev) => ({
            ...prev,
            layout: { ...prev.layout, x, y },
          }));
        }}
        onQuickSave={() => void quickSaveState(true)}
        onQuickLoad={() => void quickSaveState(false)}
        onOpenMenu={goHome}
        onFinishButton={() => setPage('finishes')}
        onSaveLayout={saveLayoutAndReturn}
      />

      {/* Menu overlay screens */}
      {page !== 'game' && renderPage()}

      {/* Rename Save Slot Dialog */}
      <ModalDialog
        open={renameModalOpen}
        title={l('اسم خانة الحفظ', 'Save slot name')}
        ar={ar}
        onClose={() => setRenameModalOpen(false)}
      >
        <input
          type="text"
          maxLength={32}
          value={renameDraft}
          onChange={(e) => setRenameDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') saveSlotRename();
          }}
          autoFocus
          className="w-full px-3 py-2 rounded-[7px] border border-[#b47739] bg-[#0d141a] text-[#ffedd1] text-[15px] focus:outline-none focus:ring-2 focus:ring-[#ffc46b]"
        />
        <div className="flex gap-2 mt-4">
          <MenuButton onClick={() => setRenameModalOpen(false)}>
            {l('إلغاء', 'Cancel')}
          </MenuButton>
          <MenuButton onClick={saveSlotRename}>
            {l('حفظ الاسم', 'Save name')}
          </MenuButton>
        </div>
      </ModalDialog>

      {/* Confirm Replace Save Slot Dialog */}
      <ModalDialog
        open={replaceSaveModal !== null}
        title={l('استبدال خانة الحفظ؟', 'Replace this save slot?')}
        ar={ar}
        onClose={() => setReplaceSaveModal(null)}
      >
        <p className="text-sm text-[#efdbbd] leading-relaxed">
          {l(
            'سيُستبدل الحفظ الموجود. تأكد أن الملف من نسخة متوافقة قبل الاستعادة.',
            'The current save will be replaced. Make sure the file is from a compatible build before restoring it.',
          )}
        </p>
        <div className="flex gap-2 mt-4">
          <MenuButton onClick={() => setReplaceSaveModal(null)}>
            {l('إلغاء', 'Cancel')}
          </MenuButton>
          <MenuButton
            onClick={() => {
              if (replaceSaveModal) {
                void commitSaveImport(replaceSaveModal.file, replaceSaveModal.slotIndex);
              }
              setReplaceSaveModal(null);
            }}
          >
            {l('استبدال', 'Replace')}
          </MenuButton>
        </div>
      </ModalDialog>

      {/* Remap Gamepad Buttons Dialog */}
      <ModalDialog
        open={remapModalOpen}
        title={l('اختر الزر الذي تريد تغييره', 'Choose the gamepad action to remap')}
        ar={ar}
        onClose={() => {
          setCaptureGamepadAction(-1);
          setRemapModalOpen(false);
        }}
      >
        {captureGamepadAction >= 0 ? (
          <div className="space-y-4">
            <p className="text-center text-[#ffc46b] text-base">
              {l(
                `اضغط الزر الجديد على يد التحكم لـ ${gamepadActionNames[captureGamepadAction]}`,
                `Press the new button on your gamepad for ${gamepadActionNames[captureGamepadAction]}`,
              )}
            </p>
            <MenuButton onClick={() => setCaptureGamepadAction(-1)}>
              {l('إلغاء', 'Cancel')}
            </MenuButton>
          </div>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto arena-scroll pr-1">
            {gamepadActionNames.map((name, idx) => (
              <MenuButton
                key={GAMEPAD_PREF_KEYS[idx]}
                onClick={() => setCaptureGamepadAction(idx)}
                className="min-h-[42px] text-[14px] flex items-center justify-between px-4"
              >
                <span>{name}</span>
                <span className="font-mono text-xs text-[#ffc46b] tabular-nums">
                  {`BTN ${prefs.gamepadMappings[GAMEPAD_PREF_KEYS[idx]]}`}
                </span>
              </MenuButton>
            ))}
            <MenuButton onClick={() => setRemapModalOpen(false)} className="mt-3">
              {l('إلغاء', 'Cancel')}
            </MenuButton>
          </div>
        )}
      </ModalDialog>

      {/* Toast message matching Android Toast */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#141a20]/95 border border-[#b47739] text-[#ffedd1] text-sm shadow-lg whitespace-nowrap"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
};
export default App;
