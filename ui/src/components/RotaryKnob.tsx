import { useCallback, useRef } from 'react';

interface RotaryKnobProps {
  id: string;
  label: string;
  value: number;
  min?: number;
  max: number;
  defaultValue?: number;
  formatted: string;
  accent?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  onCommit: (value: number) => void;
}

const START_DEG = -135;
const SWEEP_DEG = 270;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, fromDeg: number, toDeg: number) {
  const s = polar(cx, cy, r, fromDeg);
  const e = polar(cx, cy, r, toDeg);
  const large = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export function RotaryKnob({
  id,
  label,
  value,
  min = 0,
  max,
  defaultValue = 100,
  formatted,
  accent = '#ff572c',
  disabled = false,
  onChange,
  onCommit
}: RotaryKnobProps) {
  const dragRef = useRef<{ y: number; start: number } | null>(null);
  const latestRef = useRef(value);
  latestRef.current = value;

  const clamped = Math.max(min, Math.min(max, value));
  const ratio = (clamped - min) / Math.max(max - min, 1);
  const angle = START_DEG + ratio * SWEEP_DEG;

  const apply = useCallback(
    (next: number, commit: boolean) => {
      const v = Math.round(Math.max(min, Math.min(max, next)));
      onChange(v);
      if (commit) onCommit(v);
    },
    [min, max, onChange, onCommit]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { y: e.clientY, start: clamped };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || disabled) return;
    const dy = dragRef.current.y - e.clientY;
    const sensitivity = max / 170;
    apply(dragRef.current.start + dy * sensitivity, false);
  };

  const onPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onCommit(Math.round(Math.max(min, Math.min(max, latestRef.current))));
  };

  const onWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (disabled) return;
    e.preventDefault();
    const step = e.shiftKey ? 1 : 5;
    apply(clamped + (e.deltaY < 0 ? step : -step), true);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const step = e.shiftKey ? 1 : 5;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      apply(clamped + step, true);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      apply(clamped - step, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      apply(min, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      apply(max, true);
    }
  };

  const ticks = Array.from({ length: 11 }, (_, i) => START_DEG + (i / 10) * SWEEP_DEG);
  const track = arcPath(46, 46, 36, START_DEG, START_DEG + SWEEP_DEG);
  const progress = ratio > 0.005 ? arcPath(46, 46, 36, START_DEG, angle) : '';

  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        id={id}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(clamped)}
        aria-valuetext={formatted}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        onDoubleClick={() => !disabled && apply(defaultValue, true)}
        className={`relative h-[68px] w-[68px] sm:h-[74px] sm:w-[74px] shrink-0 select-none rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff572c] ${
          disabled ? 'opacity-45 cursor-default' : 'cursor-ns-resize'
        }`}
      >
        <svg viewBox="0 0 92 92" className="h-full w-full overflow-visible" aria-hidden="true">
          {ticks.map((deg, idx) => {
            const p1 = polar(46, 46, 42, deg);
            const p2 = polar(46, 46, 45, deg);
            return (
              <line
                key={idx}
                x1={p1.x}
                y1={p1.y}
                x2={p2.x}
                y2={p2.y}
                stroke={deg <= angle + 0.5 ? accent : 'rgba(15,17,22,0.22)'}
                strokeWidth={idx % 5 === 0 ? 1.8 : 1.1}
                strokeLinecap="round"
              />
            );
          })}
          <path d={track} fill="none" stroke="rgba(15,17,22,0.10)" strokeWidth="4" strokeLinecap="round" />
          {progress && (
            <path d={progress} fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          )}
          <defs>
            <linearGradient id={`cap-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#e5e7ec" />
            </linearGradient>
          </defs>
          <circle
            cx="46"
            cy="46"
            r="27"
            fill={`url(#cap-${id})`}
            stroke="rgba(15,17,22,0.16)"
            strokeWidth="1.2"
          />
          <circle
            cx="46"
            cy="46"
            r="24"
            fill="none"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1"
          />
          <g transform={`rotate(${angle} 46 46)`}>
            <line x1="46" y1="24" x2="46" y2="33" stroke="#0f1116" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="46" cy="26.5" r="1.4" fill={accent} />
          </g>
        </svg>
      </div>
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-[#454c5a] truncate">{label}</div>
        <div className="font-mono-tech text-[20px] font-semibold tracking-tight text-[#0f1116] leading-tight mt-0.5">
          {formatted}
        </div>
        <input
          type="range"
          min={min}
          max={max}
          value={Math.round(clamped)}
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => apply(Number(e.target.value), true)}
          className="sr-only"
        />
      </div>
    </div>
  );
}
