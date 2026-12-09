import type { ReceptionListItem } from '../types/receptions.types';

const numberFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
export const formatKg = (value: number) => numberFormatter.format(value || 0);

/** Fecha operativa en formato YYYY-MM-DD (la de recepción; si falta, la de creación). */
export function isoDay(reception: ReceptionListItem): string {
  if (reception.receptionDate) return String(reception.receptionDate).slice(0, 10);
  const created = new Date(reception.createdAt);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
}

export const formatDay = (day: string) => day.split('-').reverse().join('-');

export const sumKg = (items: ReceptionListItem[]) =>
  items.reduce((total, item) => total + (item.paddyNeto || 0), 0);

export const formatMoney = (value: number) => `$${formatKg(value)}`;

/** Monto neto (sin IVA): paddy neto por precio del kilo. */
export const amountOf = (reception: ReceptionListItem) =>
  Math.round((reception.paddyNeto || 0) * (reception.price || 0));

export const sumAmount = (items: ReceptionListItem[]) =>
  items.reduce((total, item) => total + amountOf(item), 0);
