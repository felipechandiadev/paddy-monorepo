import type { Settlement } from '@/features/finances/types/finances.types';

const money = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
const kg = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

export const formatMoney = (value: unknown) => money.format(Number(value) || 0);
export const formatKg = (value: unknown) => kg.format(Number(value) || 0);

/** Día de la liquidación (AAAA-MM-DD): fecha de cierre, o la de emisión. */
export function settlementDay(settlement: Settlement): string {
  const raw = settlement.settledAt ?? settlement.issuedAt ?? settlement.createdAt ?? '';
  return String(raw).slice(0, 10);
}

export function formatDay(day: string): string {
  const [year, month, date] = day.split('-');
  return year && month && date ? `${date}-${month}-${year}` : '';
}

export const paddyKgOf = (settlement: Settlement) =>
  Number(settlement.purchasedPaddyNetoKg ?? settlement.totalPaddyNetoKg) || 0;
