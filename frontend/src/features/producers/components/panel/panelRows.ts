import { worstMeter } from '@/features/purchase-limits/format';
import type { LimitRow } from '@/features/purchase-limits/types';
import type { Producer } from '../../types/producers.types';

/** Un productor con su uso y límites de la temporada del panel (null si no hay temporada). */
export interface PanelRow {
  producer: Producer;
  limit: LimitRow | null;
}

export type PanelFilter = 'all' | 'active' | 'inactive' | 'alert' | 'nolimit' | 'idle';

const hasLimit = ({ limit }: PanelRow) => Boolean(limit?.kg || limit?.clp);
const inAlert = ({ limit }: PanelRow) => {
  const level = limit ? worstMeter(limit)?.level : undefined;
  return level === 'warning' || level === 'danger' || level === 'exceeded';
};

export const FILTERS: Record<PanelFilter, { label: string; test: (row: PanelRow) => boolean }> = {
  all: { label: 'Todos', test: () => true },
  active: { label: 'Activos', test: (row) => row.producer.isActive },
  inactive: { label: 'Inactivos', test: (row) => !row.producer.isActive },
  alert: { label: 'En alerta de límite', test: inAlert },
  nolimit: { label: 'Sin límite', test: (row) => !hasLimit(row) },
  idle: { label: 'Sin entregas', test: (row) => row.producer.isActive && (row.limit?.usedKg ?? 0) === 0 },
};

export { hasLimit, inAlert };

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter((word) => /^[A-ZÁÉÍÓÚÑ]/.test(word))
    .slice(0, 2)
    .map((word) => word[0])
    .join('');
