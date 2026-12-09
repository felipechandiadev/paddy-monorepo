'use client';

import { useEffect, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { fetchLimitStatus } from '../actions/limits.action';
import { subscribeToLimits } from '../events';
import { remainingText, worstMeter } from '../format';
import type { StatusRow } from '../types';
import { exportLimits } from '../utils/exportLimits';
import LimitsPrint from './LimitsPrint';
import RingMeter from './RingMeter';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

export interface LimitsQuery {
  seasonId: number;
  seasonLabel: string;
}

/** Columna del panel: productores con límite, del más avanzado al menos. */
export default function LimitsPanel({
  seasonId,
  seasonLabel,
  selectedId,
  onSelect,
  onClose,
}: LimitsQuery & {
  selectedId?: number;
  onSelect: (row: StatusRow) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<StatusRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');

  useEffect(() => subscribeToLimits(() => setAttempt((n) => n + 1)), []);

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

  const term = search.trim().toLowerCase();
  const visible = (rows ?? []).filter(
    (row) => !term || `${row.name} ${row.rut} ${formatChileanRut(row.rut)}`.toLowerCase().includes(term),
  );

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: 'Límites de compra',
    pageStyle: '@page { size: A4 landscape; margin: 12mm; }',
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const handleExport = async () => {
    if (!rows) return;
    setExporting(true);
    setExportError(false);
    try {
      await exportLimits(visible, seasonLabel);
    } catch (exception) {
      console.error('Error al exportar límites:', exception);
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };
  const nothingToExport = visible.length === 0;

  return (
    <section
      aria-label="Límites de compra"
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
        <div>
          <h2 className="text-lg font-semibold">Límites de compra</h2>
          <p className="text-sm text-gray-500">{seasonLabel}</p>
        </div>
        <div className="flex items-center gap-1">
          {exportError && <span className="text-sm text-rose-700">No se pudo exportar.</span>}
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={nothingToExport || exporting}
            title="Exportar a Excel"
            aria-label="Exportar a Excel"
            className="flex h-10 w-10 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
          >
            <span
              className={`material-symbols-outlined text-2xl ${exporting ? 'animate-spin' : ''}`}
              aria-hidden
            >
              {exporting ? 'progress_activity' : 'table_view'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => handlePrint()}
            disabled={nothingToExport}
            title="Imprimir"
            aria-label="Imprimir"
            className="flex h-10 w-10 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-2xl" aria-hidden>
              print
            </span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar columna"
            className="font-semibold"
          >
            <span className="text-sm text-sky-700 md:hidden">← Volver</span>
            <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">
              ×
            </span>
          </button>
        </div>
      </header>

      <div className="border-b border-gray-200 px-4 py-3">
        <TextField
          label="Buscar por productor o RUT"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          startIcon="search"
        />
      </div>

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
        ) : visible.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">
            Ningún productor coincide con la búsqueda.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-gray-200 bg-white text-xs uppercase text-gray-500">
              <tr>
                <th className="px-2 py-2">Productor</th>
                <th className="px-2 py-2">Uso del límite</th>
                <th className="px-2 py-2 text-right">Disponible o exceso</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => {
                const worst = worstMeter(row);
                const selected = row.producerId === selectedId;
                return (
                  <tr
                    key={row.producerId}
                    tabIndex={0}
                    aria-selected={selected}
                    onClick={() => onSelect(row)}
                    onKeyDown={(event) => event.key === 'Enter' && onSelect(row)}
                    className={`cursor-pointer border-b border-gray-100 outline-none focus-visible:bg-sky-50 ${
                      selected ? 'bg-sky-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-2 py-2">
                      <span className="block font-medium">{row.name}</span>
                      <span className="text-xs text-gray-500">{formatChileanRut(row.rut)}</span>
                    </td>
                    <td className="px-2 py-2">
                      <span className="flex items-center gap-4">
                        <RingMeter meter={row.kg} kind="kg" />
                        <RingMeter meter={row.clp} kind="clp" />
                      </span>
                    </td>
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

      <footer className="border-t border-gray-200 px-4 py-3 text-sm font-semibold">
        {visible.length} de {rows?.length ?? 0} productores con límite
      </footer>

      <div className="hidden">
        <LimitsPrint
          ref={printRef}
          seasonLabel={seasonLabel}
          filtersLabel={term ? `Búsqueda: "${search.trim()}"` : ''}
          rows={visible}
        />
      </div>
    </section>
  );
}
