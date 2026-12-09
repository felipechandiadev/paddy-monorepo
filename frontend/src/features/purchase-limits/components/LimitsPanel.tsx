'use client';

import { useEffect, useState } from 'react';
import { fetchLimitStatus } from '../actions/limits.action';
import { formatPercent, remainingText, worstMeter } from '../format';
import type { StatusRow } from '../types';
import TrafficLight from './TrafficLight';

export interface LimitsQuery {
  seasonId: number;
  seasonLabel: string;
}

/** Columna del panel: productores con límite, del más avanzado al menos. */
export default function LimitsPanel({
  seasonId,
  seasonLabel,
  onClose,
}: LimitsQuery & { onClose: () => void }) {
  const [rows, setRows] = useState<StatusRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchLimitStatus(seasonId).then((response) => {
      if (cancelled) return;
      if (!response.success) {
        setError(response.error);
        return;
      }
      const percent = (row: StatusRow) => worstMeter(row)?.percent ?? 0;
      setRows([...response.data.rows].sort((a, b) => percent(b) - percent(a)));
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, attempt]);

  return (
    <section
      aria-label="Límites de compra"
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
        <div>
          <h2 className="text-lg font-semibold">Límites de compra</h2>
          <p className="text-sm text-gray-500">{seasonLabel} · izquierda kilos, derecha pesos</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar columna" className="font-semibold">
          <span className="text-sm text-sky-700 md:hidden">← Volver</span>
          <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
        </button>
      </header>

      <div className="flex-1 overflow-auto px-2">
        {error ? (
          <div className="p-6 text-center text-sm text-rose-700">
            <p>{error}</p>
            <button
              type="button"
              className="mt-2 font-semibold underline"
              onClick={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            >
              Reintentar
            </button>
          </div>
        ) : !rows ? (
          <p className="p-6 text-center text-sm text-gray-500">Cargando límites…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">No hay productores con límite.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-gray-200 bg-white text-xs uppercase text-gray-500">
              <tr>
                <th className="px-2 py-2">Productor</th>
                <th className="px-2 py-2 text-right">Kg</th>
                <th className="px-2 py-2 text-right">$</th>
                <th className="px-2 py-2 text-right">Disponible o exceso</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const worst = worstMeter(row);
                return (
                  <tr key={row.producerId} className="border-b border-gray-100">
                    <td className="px-2 py-2">
                      <span className="mr-2">
                        <TrafficLight kg={row.kg} clp={row.clp} />
                      </span>
                      {row.name}
                    </td>
                    <td className="px-2 py-2 text-right">{row.kg ? formatPercent(row.kg.percent) : '—'}</td>
                    <td className="px-2 py-2 text-right">{row.clp ? formatPercent(row.clp.percent) : '—'}</td>
                    <td className="whitespace-nowrap px-2 py-2 text-right">
                      {worst && remainingText(worst, worst.kind)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
