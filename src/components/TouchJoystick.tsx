import { useRef, useState } from 'react';

interface TouchJoystickProps {
  onChange: (x: number, y: number) => void;
}

const OUTER_RADIUS = 52;
const KNOB_MAX_OFFSET = 32;

export function TouchJoystick({ onChange }: TouchJoystickProps) {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > KNOB_MAX_OFFSET) {
      dx = (dx / dist) * KNOB_MAX_OFFSET;
      dy = (dy / dist) * KNOB_MAX_OFFSET;
    }

    setKnobOffset({ x: dx, y: dy });
    // Invert Y so dragging up sends +1 (walk forward)
    onChange(dx / KNOB_MAX_OFFSET, -dy / KNOB_MAX_OFFSET);
  };

  const reset = () => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onChange(0, 0);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointerIdRef.current = e.pointerId;
    setActive(true);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== pointerIdRef.current) return;
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    reset();
  };

  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Movement joystick"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative flex items-center justify-center rounded-full touch-none select-none"
      style={{
        width: OUTER_RADIUS * 2,
        height: OUTER_RADIUS * 2,
        backgroundColor: active ? 'rgba(18, 12, 14, 0.72)' : 'rgba(12, 8, 9, 0.48)',
        border: active ? '1.5px solid rgba(220, 38, 38, 0.65)' : '1.5px solid rgba(255, 255, 255, 0.22)',
      }}
    >
      {/* Subtle cardinal ticks */}
      <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 h-1.5 w-0.5 bg-white/25" />
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 h-1.5 w-0.5 bg-white/25" />
      <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-0.5 bg-white/25" />
      <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-1.5 h-0.5 bg-white/25" />

      {/* Thumb knob */}
      <div
        className="pointer-events-none rounded-full transition-colors duration-100"
        style={{
          width: 44,
          height: 44,
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          backgroundColor: active ? 'rgba(220, 38, 38, 0.85)' : 'rgba(232, 228, 226, 0.32)',
          border: active ? '1.5px solid rgba(254, 202, 202, 0.8)' : '1.5px solid rgba(255, 255, 255, 0.42)',
        }}
      />
    </div>
  );
}
