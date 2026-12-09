export type LimitLevel = 'ok' | 'warning' | 'danger' | 'exceeded';

export interface Thresholds {
  warningPct: number;
  dangerPct: number;
}

export const percentOf = (used: number, limit: number) =>
  limit > 0 ? (used / limit) * 100 : 0;

/**
 * Verde bajo el primer corte; amarillo hasta antes del segundo;
 * naranja desde el segundo hasta el 100% inclusive; rojo (excedido) sobre el 100%.
 */
export function levelFor(percent: number, { warningPct, dangerPct }: Thresholds): LimitLevel {
  if (percent > 100) return 'exceeded';
  if (percent >= dangerPct) return 'danger';
  if (percent >= warningPct) return 'warning';
  return 'ok';
}
