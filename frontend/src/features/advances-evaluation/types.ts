export interface EvaluationSummary {
  count: number;
  capital: number;
  interest: number;
  producers: number;
  averageAgeDays: number;
}

export interface AgingBucket {
  key: string;
  label: string;
  fromDays: number;
  toDays: number | null;
  count: number;
  amount: number;
  advanceIds: number[];
}

export interface ProducerCost {
  producerId: number;
  name: string;
  rut: string;
  capital: number;
  interest: number;
}

export interface ConcentrationRow {
  producerId: number;
  name: string;
  rut: string;
  count: number;
  capital: number;
  share: number;
}

export interface AdvancesEvaluation {
  seasonId: number | null;
  previousSeasonId: number | null;
  summary: EvaluationSummary;
  previousSummary: EvaluationSummary | null;
  aging: AgingBucket[];
  ageFilter: { fromDays: number; toDays: number | null } | null;
  cost: {
    byMonth: { month: string; interest: number }[];
    byProducer: ProducerCost[];
    projection: { days: number; interest: number }[];
    inconsistencies: { advanceId: number; producerName: string; amount: number; issue: string }[];
  };
  concentration: { total: number; top5Share: number; rows: ConcentrationRow[] };
}

export type EvaluationResult =
  | { success: true; data: AdvancesEvaluation }
  | { success: false; error: string };

/** Id de temporada, o histórico completo. */
export type EvaluationScope = number | 'historico';
