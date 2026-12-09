/** Respuesta de /analytics/dashboard-metrics para una cosecha o el histórico. */
export interface DashboardMetrics {
  seasonId: number | null;
  stock: { depositKg: number; ownKg: number; totalKg: number };
  receptions: { total: number; pending: number; settled: number };
  producers: number;
  settlements: { issued: number; completed: number; amount: number };
  advances: { count: number; active: number; exposure: number; capital: number; interest: number };
}

/** Id de cosecha, o histórico completo. */
export type DashboardScope = number | 'historico';

export interface SeasonOption {
  id: number;
  name: string;
}

export type MetricsResult =
  | { success: true; data: DashboardMetrics }
  | { success: false; error: string };
