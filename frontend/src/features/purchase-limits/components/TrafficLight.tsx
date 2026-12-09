import { describeMeters } from '../format';
import type { LimitLevel, Meters } from '../types';

export const LEVEL_COLOR: Record<LimitLevel, string> = {
  ok: '#10b981',
  warning: '#facc15',
  danger: '#f97316',
  exceeded: '#dc2626',
};
const NO_LIMIT_COLOR = '#d1d5db';

/** Círculo partido: izquierda kg, derecha pesos. Sin ningún límite no se dibuja. */
export default function TrafficLight({ kg, clp, size = 18 }: Meters & { size?: number }) {
  if (!kg && !clp) return null;
  const text = describeMeters({ kg, clp });

  return (
    <svg
      role="img"
      aria-label={text}
      viewBox="0 0 20 20"
      width={size}
      height={size}
      className="inline-block shrink-0 align-middle"
      data-kg={kg?.level ?? 'none'}
      data-clp={clp?.level ?? 'none'}
    >
      <title>{text}</title>
      <path d="M9.25 0.03 A10 10 0 0 0 9.25 19.97 Z" fill={kg ? LEVEL_COLOR[kg.level] : NO_LIMIT_COLOR} />
      <path d="M10.75 0.03 A10 10 0 0 1 10.75 19.97 Z" fill={clp ? LEVEL_COLOR[clp.level] : NO_LIMIT_COLOR} />
    </svg>
  );
}
