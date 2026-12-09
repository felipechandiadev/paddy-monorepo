import { formatPercent } from '../format';
import type { LimitKind, LimitLevel, Meter } from '../types';
import { LEVEL_COLOR } from './TrafficLight';

export const LEVEL_LABEL: Record<LimitLevel, string> = {
  ok: 'Normal',
  warning: 'Atención',
  danger: 'Cerca del límite',
  exceeded: 'Excedido',
};

const RADIUS = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** Anillo de avance con el porcentaje al lado. Sin límite se dibuja un anillo punteado. */
export default function RingMeter({ meter, kind }: { meter: Meter | null; kind: LimitKind }) {
  const unit = kind === 'kg' ? 'Kilos' : 'Pesos';
  const fill = meter ? Math.min(meter.percent, 100) / 100 : 0;
  const color = meter ? LEVEL_COLOR[meter.level] : '#d1d5db';
  const alert = meter && (meter.level === 'danger' || meter.level === 'exceeded');
  const text = meter ? `${unit}: ${formatPercent(meter.percent)}, ${LEVEL_LABEL[meter.level]}` : `${unit}: sin límite`;

  return (
    <span className="flex items-center gap-2" title={text}>
      <svg role="img" aria-label={text} viewBox="0 0 36 36" width={34} height={34} className="shrink-0">
        <circle
          cx="18"
          cy="18"
          r={RADIUS}
          fill="none"
          stroke={meter ? '#e5e7eb' : '#d1d5db'}
          strokeWidth="4"
          strokeDasharray={meter ? undefined : '3 4'}
        />
        {meter && (
          <circle
            cx="18"
            cy="18"
            r={RADIUS}
            fill="none"
            stroke={color}
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE * fill} ${CIRCUMFERENCE}`}
            transform="rotate(-90 18 18)"
          />
        )}
      </svg>
      <span className="leading-tight">
        <span className="block text-sm font-semibold tabular-nums" style={alert ? { color } : undefined}>
          {meter ? formatPercent(meter.percent) : '—'}
        </span>
        <span className="block text-[11px] text-gray-500">
          {kind === 'kg' ? 'kg' : '$'}
          {alert ? ` · ${LEVEL_LABEL[meter.level]}` : ''}
        </span>
      </span>
    </span>
  );
}
