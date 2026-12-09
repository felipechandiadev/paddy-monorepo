'use client';

import { useCallback, useEffect, useReducer, useState } from 'react';
import { fetchLimitStatus } from '../actions/limits.action';
import { subscribeToLimits } from '../events';
import type { StatusRow } from '../types';

/**
 * Semáforos de las temporadas pedidas (null = la activa), una consulta por temporada.
 * `refreshKey` vuelve a consultar cuando cambia, por ejemplo al recargar un listado.
 */
export function useLimitStatus(seasonIds: (number | null)[], refreshKey?: unknown) {
  const wanted = Array.from(new Set(seasonIds.map((id) => id ?? 0))).sort().join(',');
  const [bySeason, setBySeason] = useState(new Map<number, Map<number, StatusRow>>());
  const [version, bump] = useReducer((value: number) => value + 1, 0);

  useEffect(() => subscribeToLimits(bump), []);

  useEffect(() => {
    if (wanted === '') return;
    let cancelled = false;
    void Promise.all(
      wanted.split(',').map(async (key) => {
        const response = await fetchLimitStatus(Number(key) || undefined).catch(() => null);
        const rows = response?.success ? response.data.rows : [];
        return [Number(key), new Map(rows.map((row) => [row.producerId, row]))] as const;
      }),
    ).then((entries) => {
      if (!cancelled) setBySeason(new Map(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, version, refreshKey]);

  return useCallback(
    (producerId?: number, seasonId?: number | null) =>
      producerId ? bySeason.get(seasonId ?? 0)?.get(producerId) : undefined,
    [bySeason],
  );
}
