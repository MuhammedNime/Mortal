import React, { useEffect, useRef } from 'react';
import { PAD_BUTTON_BITS, type PadLayout, clamp } from '../constants';

interface ControllerPadProps {
  visible: boolean;
  ar: boolean;
  layout: PadLayout;
  mask: number;
  finishAvailable: boolean;
  finishMoveActive: boolean;
  editing: boolean;
  onMaskChange: (nextTouchMask: number) => void;
  onFacingChange: (faceLeft: boolean) => void;
  onLayoutChange: (x: number[], y: number[]) => void;
  onQuickSave: () => void;
  onQuickLoad: () => void;
  onOpenMenu: () => void;
  onFinishButton: () => void;
  onSaveLayout: () => void;
}

function rgbaWithOpacity(r: number, g: number, b: number, a: number, opacity: number): string {
  return `rgba(${r}, ${g}, ${b}, ${(a * opacity).toFixed(3)})`;
}

/**
 * Full HTML5 Canvas port of ControllerPad.java:
 * preserves exact coordinates, button bitmasks, colors, scale, opacity,
 * multi-touch pointer events, and interactive drag-to-reposition edit mode.
 */
export const ControllerPad: React.FC<ControllerPadProps> = ({
  visible,
  ar,
  layout,
  mask,
  finishAvailable,
  finishMoveActive,
  editing,
  onMaskChange,
  onFacingChange,
  onLayoutChange,
  onQuickSave,
  onQuickLoad,
  onOpenMenu,
  onFinishButton,
  onSaveLayout,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragIndexRef = useRef<number>(-1);
  const faceLeftRef = useRef<boolean>(false);

  const propsRef = useRef({
    ar,
    layout,
    mask,
    finishAvailable,
    finishMoveActive,
    editing,
    onMaskChange,
    onFacingChange,
    onLayoutChange,
    onQuickSave,
    onQuickLoad,
    onOpenMenu,
    onFinishButton,
    onSaveLayout,
  });
  propsRef.current = {
    ar,
    layout,
    mask,
    finishAvailable,
    finishMoveActive,
    editing,
    onMaskChange,
    onFacingChange,
    onLayoutChange,
    onQuickSave,
    onQuickLoad,
    onOpenMenu,
    onFinishButton,
    onSaveLayout,
  };

  const getGeometry = (width: number, height: number) => {
    const p = propsRef.current;
    const baseRadius = Math.min(height * 0.083, width * 0.041) * p.layout.scale;
    const radiusFor = (index: number) => {
      if (index === 0) return baseRadius * 2.55;
      return index === 13 ? baseRadius * 1.4 : baseRadius;
    };
    const px = (index: number) => {
      const r = radiusFor(index);
      return Math.max(r, Math.min(width - r, p.layout.x[index] * width));
    };
    const py = (index: number) => {
      const r = radiusFor(index);
      return Math.max(r, Math.min(height - r, p.layout.y[index] * height));
    };
    return { baseRadius, radiusFor, px, py };
  };

  const hitTest = (x: number, y: number, width: number, height: number): number => {
    const p = propsRef.current;
    const { radiusFor, px, py } = getGeometry(width, height);
    for (let index = p.layout.x.length - 1; index >= 0; index--) {
      if (index === 13 && !p.finishAvailable && !p.editing) continue;
      if (Math.hypot(x - px(index), y - py(index)) <= radiusFor(index) * 1.08) {
        return index;
      }
    }
    return -1;
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const p = propsRef.current;
    const { baseRadius, radiusFor, px, py } = getGeometry(width, height);
    if (baseRadius <= 0) return;

    const opacity = p.layout.opacity;

    const drawCircle = (
      cx: number,
      cy: number,
      radius: number,
      pressed: boolean,
      label: string,
      index: number,
    ) => {
      let r = 13;
      let g = 23;
      let b = 32;
      let a = 0x99 / 255;

      if (pressed) {
        r = 184;
        g = 236;
        b = 132;
        a = 0xee / 255;
      } else if (index === 13) {
        r = 164;
        g = 57;
        b = 82;
        a = 0xee / 255;
      } else if (index >= 4 && index <= 6) {
        r = 35;
        g = 82;
        b = 122;
        a = 0xaf / 255;
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = rgbaWithOpacity(r, g, b, a, opacity);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1, radius - 2), 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = rgbaWithOpacity(230, 201, 120, 0xee / 255, opacity);
      ctx.stroke();

      if (label) {
        const fontSize = Math.min(
          baseRadius * 0.83,
          (radius * 1.6) / Math.max(1, label.length * 0.68),
        );
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = rgbaWithOpacity(255, 238, 204, 1, opacity);
        ctx.fillText(label, cx, cy + 1);
      }
    };

    const labels = [
      '',
      'C',
      'B',
      'A',
      'Z',
      'Y',
      'X',
      'START',
      p.ar ? 'حفظ' : 'SAVE',
      p.ar ? 'تحميل' : 'LOAD',
      '☰',
      '↑✦',
      '↶',
      p.ar
        ? p.finishMoveActive
          ? 'فنش ✦'
          : 'فنش'
        : p.finishMoveActive
          ? 'FINISH ✦'
          : 'FINISH',
    ];

    for (let i = 0; i < p.layout.x.length; i++) {
      if (i === 13 && !p.finishAvailable && !p.editing) continue;
      const bits = PAD_BUTTON_BITS[i];
      const pressed = i === dragIndexRef.current || (bits !== 0 && (p.mask & bits) === bits);
      drawCircle(px(i), py(i), radiusFor(i), pressed, labels[i], i);
    }

    // D-pad arrows & inner stick
    const centerX = px(0);
    const centerY = py(0);
    ctx.font = `700 ${baseRadius * 0.86}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = rgbaWithOpacity(240, 223, 191, 1, opacity);
    ctx.fillText('▲', centerX, centerY - baseRadius * 1.72);
    ctx.fillText('▼', centerX, centerY + baseRadius * 1.72);
    ctx.fillText('◀', centerX - baseRadius * 1.8, centerY + baseRadius * 0.04);
    ctx.fillText('▶', centerX + baseRadius * 1.8, centerY + baseRadius * 0.04);

    const horizontal =
      ((p.mask & 128) !== 0 ? baseRadius : (p.mask & 64) !== 0 ? -baseRadius : 0) + centerX;
    const vertical =
      ((p.mask & 32) !== 0 ? baseRadius : (p.mask & 16) !== 0 ? -baseRadius : 0) + centerY;
    drawCircle(horizontal, vertical, baseRadius * 0.88, (p.mask & 240) !== 0, '', 0);

    if (p.editing) {
      const bx = 0.29 * width;
      const by = 0.42 * height;
      const bw = 0.42 * width;
      const bh = 0.14 * height;
      ctx.fillStyle = rgbaWithOpacity(49, 90, 101, 0.94, Math.max(opacity, 0.85));
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = rgbaWithOpacity(230, 201, 120, 0.9, 1);
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#ffffff';
      const msg = p.ar ? 'اسحب الأزرار ثم اضغط هنا للحفظ' : 'Drag controls, then tap here to save';
      const fontSize = Math.max(12, Math.min(baseRadius * 0.56, (bw * 0.9) / Math.max(1, msg.length * 0.55)));
      ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, width / 2, by + bh / 2);
    }
  };

  useEffect(() => {
    if (!visible) return;
    draw();
    const onResize = () => draw();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  });

  const recomputeTouchMask = (width: number, height: number) => {
    const p = propsRef.current;
    const { baseRadius, px, py } = getGeometry(width, height);
    let nextMask = 0;

    pointersRef.current.forEach((pt) => {
      const index = hitTest(pt.x, pt.y, width, height);
      if (index < 0) return;
      if (index === 0) {
        const dx = pt.x - px(0);
        const dy = pt.y - py(0);
        const threshold = baseRadius * 0.29;
        if (Math.abs(dx) > Math.max(threshold, Math.abs(dy) * 0.42)) {
          faceLeftRef.current = dx < 0;
          p.onFacingChange(faceLeftRef.current);
          nextMask |= faceLeftRef.current ? 64 : 128;
        }
        if (Math.abs(dy) > Math.max(threshold, Math.abs(dx) * 0.42)) {
          nextMask |= dy < 0 ? 16 : 32;
        }
      } else if (index === 12) {
        nextMask |= (faceLeftRef.current ? 128 : 64) | 2048;
      } else if (index < 8 || index === 11) {
        nextMask |= PAD_BUTTON_BITS[index];
      }
    });

    p.onMaskChange(nextMask);
    draw();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = propsRef.current;

    if (p.editing) {
      const nx = clamp(x / Math.max(1, rect.width), 0, 1);
      const ny = clamp(y / Math.max(1, rect.height), 0, 1);
      if (nx > 0.29 && nx < 0.71 && ny > 0.42 && ny < 0.56) {
        dragIndexRef.current = -1;
        p.onSaveLayout();
        return;
      }
      dragIndexRef.current = hitTest(x, y, rect.width, rect.height);
      draw();
      return;
    }

    const index = hitTest(x, y, rect.width, rect.height);
    if (index === 8) {
      p.onQuickSave();
      return;
    }
    if (index === 9) {
      p.onQuickLoad();
      return;
    }
    if (index === 10) {
      p.onOpenMenu();
      return;
    }
    if (index === 13) {
      if (!p.finishMoveActive) {
        p.onFinishButton();
      }
      return;
    }

    pointersRef.current.set(e.pointerId, { x, y });
    recomputeTouchMask(rect.width, rect.height);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const p = propsRef.current;

    if (p.editing) {
      if (dragIndexRef.current >= 0) {
        const nextX = [...p.layout.x];
        const nextY = [...p.layout.y];
        nextX[dragIndexRef.current] = clamp(x / Math.max(1, rect.width), 0, 1);
        nextY[dragIndexRef.current] = clamp(y / Math.max(1, rect.height), 0, 1);
        p.onLayoutChange(nextX, nextY);
      }
      return;
    }

    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x, y });
    recomputeTouchMask(rect.width, rect.height);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const p = propsRef.current;

    if (p.editing) {
      dragIndexRef.current = -1;
      draw();
      return;
    }

    pointersRef.current.delete(e.pointerId);
    recomputeTouchMask(rect.width, rect.height);
  };

  const handlePointerCancel = () => {
    dragIndexRef.current = -1;
    pointersRef.current.clear();
    propsRef.current.onMaskChange(0);
    draw();
  };

  if (!visible) return null;

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      aria-label={
        ar
          ? 'أزرار لمس: الاتجاهات، A وB وC وX وY وZ، بدء، لكمة علوية، ركلة خلفية، فنش، حفظ، تحميل والقائمة. يمكن تكبيرها وتغيير أماكنها من الإعدادات.'
          : 'Touch controls: directions, A, B, C, X, Y, Z, Start, uppercut, back kick, finish, save, load, and menu. Change their size and positions in settings.'
      }
      className="fixed inset-0 w-full h-full touch-none cursor-pointer z-10"
    />
  );
};
