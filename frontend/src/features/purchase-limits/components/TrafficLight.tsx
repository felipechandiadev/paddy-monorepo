import { formatPercent } from '../format';
import type { LimitLevel } from '../types';

const STYLES: Record<LimitLevel, { color: string; label: string }> = {
  ok: { color: 'bg-emerald-500', label: 'Dentro del límite' },
  warning: { color: 'bg-amber-400', label: 'Acercándose al límite' },
  danger: { color: 'bg-red-600', label: 'Muy cerca del límite' },
  exceeded: { color: 'bg-red-600', label: 'Límite superado' },
};

export default function TrafficLight({ level, percent }: { level: LimitLevel; percent: number }) {
  const { color, label } = STYLES[level];
  const text = `${label} (${formatPercent(percent)})`;

  return (
    <span
      role="img"
      aria-label={text}
      title={text}
      data-level={level}
      className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full ${color}`}
    >
      {level === 'exceeded' && (
        <svg viewBox="0 0 10 10" className="h-2 w-2" aria-hidden>
          <path d="M2 2l6 6M8 2L2 8" stroke="white" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
