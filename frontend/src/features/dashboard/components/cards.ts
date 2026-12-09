import type { DashboardMetrics } from '../types';

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const currency = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});
const percent = new Intl.NumberFormat('es-CL', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** stock = existencias en kilos; money = liquidación y dinero; people = administración y productores. */
export type CardFamily = 'stock' | 'money' | 'people';

export const FAMILY_LABEL: Record<CardFamily, string> = {
  stock: 'Existencias (kg)',
  money: 'Liquidación y dinero',
  people: 'Administración y productores',
};

export interface CardDefinition {
  id: string;
  title: string;
  tone: 'operation' | 'totals';
  /** Familia de color: tarjetas relacionadas comparten color. */
  family: CardFamily;
  /** Alcance inicial: la cosecha activa o el histórico. */
  defaultScope: 'active' | 'historico';
  hasData: (m: DashboardMetrics) => boolean;
  value: (m: DashboardMetrics) => string;
  supporting: (m: DashboardMetrics, scopeName: string) => string;
}

export const CARDS: CardDefinition[] = [
  {
    id: 'status',
    title: 'Estado operacional',
    family: 'stock',
    tone: 'operation',
    defaultScope: 'active',
    hasData: (m) => m.stock.totalKg > 0,
    value: (m) => `${percent.format(ratio(m.stock.ownKg, m.stock.totalKg))} comprado`,
    supporting: (_, scope) => `Libro de existencias · ${scope}`,
  },
  {
    id: 'pending',
    title: 'Recepciones por liquidar',
    family: 'money',
    tone: 'operation',
    defaultScope: 'active',
    hasData: (m) => m.receptions.total > 0,
    value: (m) => `${number.format(m.receptions.pending)} pendientes`,
    supporting: () => '',
  },
  {
    id: 'deposit',
    title: 'Recepcionados (no liquidados)',
    family: 'stock',
    tone: 'operation',
    defaultScope: 'active',
    hasData: (m) => m.stock.totalKg > 0,
    value: (m) => `${number.format(m.stock.depositKg)} kg`,
    supporting: () => 'Saldo depósito · paddy neto recibido',
  },
  {
    id: 'settled',
    title: 'Liquidados',
    family: 'stock',
    tone: 'operation',
    defaultScope: 'active',
    hasData: (m) => m.stock.totalKg > 0,
    value: (m) => `${number.format(m.stock.ownKg)} kg`,
    supporting: () => 'Saldo propio · liquidaciones completadas',
  },
  {
    id: 'total',
    title: 'Total temporada',
    family: 'stock',
    tone: 'operation',
    defaultScope: 'active',
    hasData: (m) => m.stock.totalKg > 0,
    value: (m) => `${number.format(m.stock.totalKg)} kg`,
    supporting: (_, scope) => `Total recibido · ${scope}`,
  },
  {
    id: 'producers',
    title: 'Productores registrados',
    family: 'people',
    tone: 'totals',
    defaultScope: 'historico',
    hasData: (m) => m.producers > 0,
    value: (m) => number.format(m.producers),
    supporting: (m) => `${number.format(m.receptions.pending)} recepciones analizadas`,
  },
  {
    id: 'receptions',
    title: 'Recepciones totales',
    family: 'people',
    tone: 'totals',
    defaultScope: 'historico',
    hasData: (m) => m.receptions.total > 0,
    value: (m) => number.format(m.receptions.total),
    supporting: (m) => `${number.format(m.receptions.settled)} liquidadas`,
  },
  {
    id: 'completed-settlements',
    title: 'Liquidaciones completadas',
    family: 'money',
    tone: 'totals',
    defaultScope: 'active',
    hasData: (m) => m.settlements.issued > 0,
    value: (m) => number.format(m.settlements.completed),
    supporting: (m) =>
      `${percent.format(ratio(m.settlements.completed, m.settlements.issued))} del total emitido`,
  },
  {
    id: 'liquidated-amount',
    title: 'Monto liquidado',
    family: 'money',
    tone: 'totals',
    defaultScope: 'active',
    hasData: (m) => m.settlements.completed > 0,
    value: (m) => currency.format(m.settlements.amount),
    supporting: (m) =>
      `Promedio ${currency.format(ratio(m.settlements.amount, m.settlements.completed))} por liquidacion`,
  },
  {
    id: 'active-advances',
    title: 'Anticipos vigentes',
    family: 'money',
    tone: 'totals',
    defaultScope: 'active',
    hasData: (m) => m.advances.count > 0,
    value: (m) => number.format(m.advances.active),
    supporting: (m) => `${currency.format(m.advances.exposure)} de exposicion activa`,
  },
  {
    id: 'capital-advanced',
    title: 'Capital anticipado acumulado',
    family: 'money',
    tone: 'totals',
    defaultScope: 'historico',
    hasData: (m) => m.advances.count > 0,
    value: (m) => currency.format(m.advances.capital),
    supporting: (m) => `${currency.format(m.advances.interest)} en intereses devengados`,
  },
];
