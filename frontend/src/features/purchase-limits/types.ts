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

export interface SeasonTotal {
  seasonId: number;
  settings: LimitSettings;
  usedKg: number;
  usedAmount: number;
  /** Suma de los límites ya asignados a productores. */
  assignedKg: number;
  assignedClp: number;
  kg: Meter | null;
  clp: Meter | null;
}

export interface TotalSuggestion {
  baseSeasonId: number;
  adjustPct: number;
  baseKg: number;
  baseAmount: number;
  suggestedKg: number | null;
  suggestedClp: number | null;
}

export interface LimitOverview {
  seasonId: number;
  settings: LimitSettings;
  rows: LimitRow[];
}

export interface LimitStatus {
  seasonId: number | null;
  settings: LimitSettings;
  total: SeasonTotal | null;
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

export interface BulkTier {
  upToKg: number | null;
  factorPct: number;
}

export interface BulkRule {
  baseType: 'seasons' | 'fixed';
  baseSeasonIds: number[];
  fixedKg: number | null;
  mode: 'tiers' | 'adjust';
  /** Variación sobre la base en modo 'adjust' (-10 = 10% menos). */
  adjustPct: number;
  tiers: BulkTier[];
  minKg: number | null;
  maxKg: number | null;
  roundKg: number;
  referencePrice: number | null;
  noHistory: 'skip' | 'default';
  defaultKg: number | null;
  replaceExisting: boolean;
}

export type BulkAction = 'create' | 'replace' | 'keep' | 'skip';
export type BulkFlag = 'noHistory' | 'min' | 'max' | 'drop';

export interface BulkRow {
  producerId: number;
  name: string;
  rut: string;
  baseKg: number;
  factorPct: number | null;
  kgAmount: number | null;
  clpAmount: number | null;
  existingKg: number | null;
  existingClp: number | null;
  action: BulkAction;
  flags: BulkFlag[];
}

export interface BulkPreview {
  seasonId: number;
  rows: BulkRow[];
}

export interface BulkApplyRow {
  producerId: number;
  kgAmount: number | null;
  clpAmount: number | null;
}

export interface BulkLastBatch {
  id: number;
  createdAt: string;
  count: number;
}

export type ActionResult<T> = { success: true; data: T } | { success: false; error: string };
