export type LimitUnit = 'kg' | 'clp';
export type LimitLevel = 'ok' | 'warning' | 'danger' | 'exceeded';

export interface LimitSettings {
  warningPct: number;
  dangerPct: number;
  defaultUnit: LimitUnit;
}

export interface Limit {
  unit: LimitUnit;
  amount: number;
}

export interface LimitRow {
  producerId: number;
  name: string;
  rut: string;
  usedKg: number;
  usedAmount: number;
  historicKg: number;
  historicAmount: number;
  limit: Limit | null;
  percent: number | null;
  level: LimitLevel | null;
}

export interface LimitOverview {
  seasonId: number;
  settings: LimitSettings;
  rows: LimitRow[];
}

export interface ProducerLimit {
  seasonId: number;
  settings: LimitSettings;
  row: LimitRow;
}

interface LimitState {
  value: number;
  percent: number;
  level: LimitLevel;
}

export interface LimitEvaluation {
  limit: Limit | null;
  before?: LimitState;
  after?: LimitState;
}

export interface EvaluateInput {
  producerId: number;
  kg: number;
  price: number;
  excludeReceptionId?: number;
}

export type ActionResult<T> = { success: true; data: T } | { success: false; error: string };
