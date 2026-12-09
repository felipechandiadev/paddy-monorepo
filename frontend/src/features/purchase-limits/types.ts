export type LimitKind = 'kg' | 'clp';
export type LimitLevel = 'ok' | 'warning' | 'danger' | 'exceeded';

export interface LimitSettings {
  warningPct: number;
  dangerPct: number;
}

/** Los dos límites que se pueden definir; null = sin ese límite. */
export interface LimitAmounts {
  kgAmount: number | null;
  clpAmount: number | null;
}

export interface Meter {
  limit: number;
  value: number;
  percent: number;
  level: LimitLevel;
}

export interface Meters {
  kg: Meter | null;
  clp: Meter | null;
}

export interface StatusRow extends Meters {
  producerId: number;
  name: string;
  rut: string;
  usedKg: number;
  usedAmount: number;
}

export interface LimitRow extends StatusRow {
  historicKg: number;
  historicAmount: number;
}

export interface LimitOverview {
  seasonId: number;
  settings: LimitSettings;
  rows: LimitRow[];
}

export interface LimitStatus {
  seasonId: number | null;
  settings: LimitSettings;
  rows: StatusRow[];
}

export interface ProducerLimit {
  seasonId: number;
  settings: LimitSettings;
  row: LimitRow;
}

export type ProjectedMeter = Meter & { before: number; incoming: number };

export interface LimitEvaluation {
  kg: ProjectedMeter | null;
  clp: ProjectedMeter | null;
}

export interface EvaluateInput {
  producerId: number;
  kg: number;
  price: number;
  excludeReceptionId?: number;
}

export type ActionResult<T> = { success: true; data: T } | { success: false; error: string };
