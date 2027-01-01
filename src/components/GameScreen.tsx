import React from 'react';
import { CHEAT_LABELS, FINISH_LABELS, VAULT_MODES, type RomMeta } from '../constants';

interface GameScreenProps {
  ar: boolean;
  romMeta: RomMeta | null;
  mask: number;
  flags: number;
  launchMode: number;
  lastFinishAction: number | null;
  slotName: string;
  editing: boolean;
}

const BIT_LABELS: ReadonlyArray<{ bit: number; label: string }> = [
  { bit: 16, label: 'UP' },
  { bit: 32, label: 'DOWN' },
  { bit: 64, label: 'LEFT' },
  { bit: 128, label: 'RIGHT' },
  { bit: 2, label: 'A' },
  { bit: 1, label: 'B' },
  { bit: 256, label: 'C' },
  { bit: 1024, label: 'X' },
  { bit: 512, label: 'Y' },
  { bit: 2048, label: 'Z' },
  { bit: 8, label: 'START' },
];

/**
 * Web counterpart to GameScreen.java (4:3 letterboxed display on #000000).
 * Honest boundary: the Android native binaries (libretro.so / libarena.so)
 * have no C/C++ source and cannot run inside a browser, so this screen
 * renders the exact 4:3 frame container with live input/modifier/mode state
 * and a clear runtime notice instead of fake gameplay.
 */
export const GameScreen: React.FC<GameScreenProps> = ({
  ar,
  romMeta,
  mask,
  flags,
  launchMode,
  lastFinishAction,
  slotName,
  editing,
}) => {
  const activeInputs = BIT_LABELS.filter((b) => (mask & b.bit) === b.bit).map((b) => b.label);
  const cheatList = (ar ? CHEAT_LABELS.ar : CHEAT_LABELS.en).filter((_, i) => (flags & (1 << i)) !== 0);
  const modeInfo = VAULT_MODES.find((m) => m.id === launchMode);
  const modeLabel =
    launchMode === 0
      ? ar
        ? 'بدء اللعبة القياسي'
        : 'Standard game launch'
      : modeInfo
        ? ar
          ? modeInfo.ar
          : modeInfo.en
        : String(launchMode);

  const finishLabel =
    lastFinishAction !== null
      ? (ar ? FINISH_LABELS.ar : FINISH_LABELS.en)[lastFinishAction] ?? null
      : null;

  return (
    <div
      className="fixed inset-0 bg-black flex items-center justify-center"
      aria-label="Game display"
    >
      <div
        className="relative flex flex-col items-center justify-center border border-[#b47739]/40 bg-[#070b0f] text-center px-6 py-5"
        style={{
          width: 'min(100vw, calc(100vh * 4 / 3))',
          height: 'min(100vh, calc(100vw * 3 / 4))',
        }}
        dir={ar ? 'rtl' : 'ltr'}
      >
        <div className="max-w-md space-y-3">
          <div className="text-[#ffc46b] text-lg sm:text-xl font-semibold tracking-wide">
            {ar ? 'شاشة المحاكي (4:3)' : 'Emulator Display (4:3)'}
          </div>

          <p className="text-[#efdbbd]/90 text-xs sm:text-sm leading-relaxed">
            {ar
              ? 'مكتبات المحاكاة الأصلية لنظام أندرويد (libretro.so و libarena.so) هي ملفات ثنائية بدون مصدر C/C++ ولا يمكن تشغيلها داخل المتصفح. يمكنك اختبار أزرار اللمس ويد التحكم، وتخصيص أماكن الأزرار، وإدارة خانات الحفظ والأسرار هنا.'
              : 'The original Android native libraries (libretro.so and libarena.so) are closed-source binaries without C/C++ source and cannot execute inside a browser. You can test touch and gamepad controls, customize the layout, and manage save slots and modifiers here.'}
          </p>

          <div className="pt-2 border-t border-[#b47739]/30 space-y-1.5 text-xs sm:text-[13px] text-[#efdbbd]">
            <div>
              <span className="text-[#ffc46b]">
                {ar ? 'ملف اللعبة: ' : 'ROM file: '}
              </span>
              {romMeta ? `${romMeta.name} (10 MiB)` : ar ? 'غير محمّل' : 'Not loaded'}
            </div>
            <div>
              <span className="text-[#ffc46b]">{ar ? 'الوضع: ' : 'Mode: '}</span>
              {modeLabel}
            </div>
            <div>
              <span className="text-[#ffc46b]">{ar ? 'خانة الحفظ: ' : 'Save slot: '}</span>
              {slotName}
            </div>
            <div>
              <span className="text-[#ffc46b]">{ar ? 'المدخلات النشطة: ' : 'Active inputs: '}</span>
              <span className="font-mono tabular-nums">
                {activeInputs.length > 0 ? activeInputs.join(' + ') : ar ? 'لا يوجد' : 'None'} ({mask})
              </span>
            </div>
            {cheatList.length > 0 && (
              <div>
                <span className="text-[#ffc46b]">{ar ? 'خيارات القتال: ' : 'Modifiers: '}</span>
                {cheatList.join(' · ')}
              </div>
            )}
            {finishLabel && (
              <div className="text-[#ff9fb0] font-medium">
                {ar ? `تم اختيار الفنش: ${finishLabel}` : `Selected finish: ${finishLabel}`}
              </div>
            )}
            {editing && (
              <div className="text-[#8ad8ec] font-medium pt-1">
                {ar ? 'وضع تعديل أماكن الأزرار' : 'Control layout editing mode'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
