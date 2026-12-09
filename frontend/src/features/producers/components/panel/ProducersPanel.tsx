'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import Select from '@/shared/components/ui/Select/Select';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { fetchLimitOverview } from '@/features/purchase-limits/actions/limits.action';
import { subscribeToLimits } from '@/features/purchase-limits/events';
import RingMeter from '@/features/purchase-limits/components/RingMeter';
import { formatQuantity, worstMeter } from '@/features/purchase-limits/format';
import { fetchProducers } from '../../actions/producers.action';
import { exportProducers } from '../../utils/exportProducers';
import type { Producer } from '../../types/producers.types';
import { FILTERS, hasLimit, initialsOf, inAlert, type PanelFilter, type PanelRow } from './panelRows';
import ProducersPrint from './ProducersPrint';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

export interface ProducersPanelQuery {
  /** Temporada de la lista (la activa); null si no hay una configurada. */
  seasonId: number | null;
  seasonLabel: string;
}

type Sort = 'name' | 'usage' | 'delivered';
const SORT_LABEL: Record<Sort, string> = {
  name: 'Nombre',
  usage: 'Mayor uso del límite',
  delivered: 'Más kilos entregados',
};
const usage = (row: PanelRow) => (row.limit ? (worstMeter(row.limit)?.percent ?? -1) : -1);

/** Columna del panel: todos los productores con su uso de límite; al elegir uno se abre el detalle. */
export default function ProducersPanel({
  seasonId,
  seasonLabel,
  selectedId,
  onSelect,
  onClose,
}: ProducersPanelQuery & {
  selectedId?: number;
  onSelect: (producer: Producer) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<PanelRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PanelFilter>('all');
  const [sort, setSort] = useState<Sort>('name');

  useEffect(() => subscribeToLimits(() => setAttempt((n) => n + 1)), []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetchProducers({ limit: 5000, sortField: 'name', sort: 'ASC', includeInactive: true }),
      seasonId ? fetchLimitOverview(seasonId) : Promise.resolve(null),
    ])
      .then(([producers, overview]) => {
        if (cancelled) return;
        if (overview && !overview.success) {
          setError(overview.error);
          return;
        }
        const limits = new Map((overview?.data.rows ?? []).map((row) => [row.producerId, row]));
        setError(null);
        setRows(producers.data.map((producer) => ({ producer, limit: limits.get(Number(producer.id)) ?? null })));
      })
      .catch(() => !cancelled && setError('No se pudieron cargar los productores'));
    return () => {
      cancelled = true;
    };
  }, [seasonId, attempt]);

  const counts = useMemo(() => {
    const all = rows ?? [];
    return Object.fromEntries(
      (Object.keys(FILTERS) as PanelFilter[]).map((key) => [key, all.filter(FILTERS[key].test).length]),
    ) as Record<PanelFilter, number>;
  }, [rows]);

  const term = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const matches = (row: PanelRow) =>
      FILTERS[filter].test(row) &&
      (!term ||
        `${row.producer.name} ${row.producer.rut} ${formatChileanRut(row.producer.rut)} ${row.producer.city} ${row.producer.email}`
          .toLowerCase()
          .includes(term));
    const sorters: Record<Sort, (a: PanelRow, b: PanelRow) => number> = {
      name: (a, b) => a.producer.name.localeCompare(b.producer.name, 'es'),
      usage: (a, b) => usage(b) - usage(a),
      delivered: (a, b) => (b.limit?.usedKg ?? 0) - (a.limit?.usedKg ?? 0),
    };
    return (rows ?? []).filter(matches).sort(sorters[sort]);
  }, [rows, term, filter, sort]);

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: 'Productores',
    pageStyle: '@page { size: A4 landscape; margin: 12mm; }',
  });
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    setExportError(false);
    try {
      await exportProducers(visible, seasonLabel);
    } catch (exception) {
      console.error('Error al exportar productores:', exception);
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };
  const nothingToExport = visible.length === 0;
  const filtersLabel = [
    term && `Búsqueda: "${search.trim()}"`,
    filter !== 'all' && `Filtro: ${FILTERS[filter].label}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const kpis: [string, number, string][] = [
    ['Registrados', counts.all, 'text-gray-900'],
    ['Activos', counts.active, 'text-emerald-700'],
    ['Con límite', (rows ?? []).filter(hasLimit).length, 'text-gray-900'],
    ['En alerta', (rows ?? []).filter(inAlert).length, 'text-orange-700'],
  ];

  return (
    <section
      aria-label="Productores registrados"
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="border-b border-gray-200 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Productores registrados</h2>
            <p className="text-sm text-gray-500">{seasonLabel || 'Sin cosecha activa'}</p>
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
              <span className={`material-symbols-outlined text-2xl ${exporting ? 'animate-spin' : ''}`} aria-hidden>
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
            <button type="button" onClick={onClose} aria-label="Cerrar columna" className="font-semibold">
              <span className="text-sm text-sky-700 md:hidden">← Volver</span>
              <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
            </button>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-4 gap-2">
          {kpis.map(([label, value, color]) => (
            <div key={label} className="rounded-lg border border-gray-200 px-2.5 py-2">
              <dt className="text-xs text-gray-500">{label}</dt>
              <dd className={`text-lg font-bold tabular-nums ${color}`}>{rows ? value : '…'}</dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="space-y-2.5 border-b border-gray-200 px-4 py-3">
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              label="Buscar por nombre, RUT, ciudad o correo"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              startIcon="search"
            />
          </div>
          <div className="w-48 shrink-0">
            <Select
              label="Ordenar por"
              options={(Object.keys(SORT_LABEL) as Sort[]).map((key) => ({ id: key, label: SORT_LABEL[key] }))}
              value={sort}
              onChange={(value) => value !== null && setSort(value as Sort)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por estado">
          {(Object.keys(FILTERS) as PanelFilter[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`rounded-full border px-3 py-1 text-sm ${
                filter === key
                  ? 'border-primary bg-primary/10 font-semibold text-primary'
                  : 'border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {FILTERS[key].label} <span className="tabular-nums text-gray-400">{rows ? counts[key] : ''}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-auto">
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
          <p className="p-6 text-center text-sm text-gray-500">Cargando productores…</p>
        ) : visible.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">Ningún productor coincide con la búsqueda o el filtro.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-gray-200 bg-gray-50 text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">Productor / RUT</th>
                <th className="px-2 py-2 text-right">Entregado</th>
                <th className="px-2 py-2">Uso del límite</th>
              </tr>
            </thead>
            <tbody>
              {visible.map(({ producer, limit }) => {
                const selected = Number(producer.id) === selectedId;
                return (
                  <tr
                    key={producer.id}
                    tabIndex={0}
                    aria-selected={selected}
                    onClick={() => onSelect(producer)}
                    onKeyDown={(event) => event.key === 'Enter' && onSelect(producer)}
                    className={`cursor-pointer border-b border-gray-100 outline-none focus-visible:bg-sky-50 ${
                      selected ? 'bg-sky-50' : 'hover:bg-gray-50'
                    }`}
                  >
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-3">
                        <span
                          aria-hidden
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-900"
                        >
                          {initialsOf(producer.name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{producer.name}</span>
                          <span className="block text-xs text-gray-500">
                            {formatChileanRut(producer.rut)} · {producer.city}
                            {!producer.isActive && <span className="font-semibold"> · Inactivo</span>}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
                      {limit && limit.usedKg > 0 ? formatQuantity(limit.usedKg, 'kg') : '—'}
                    </td>
                    <td className="px-2 py-2">
                      {limit && (limit.kg || limit.clp) ? (
                        <span className="flex items-center gap-3">
                          <RingMeter meter={limit.kg} kind="kg" />
                          <RingMeter meter={limit.clp} kind="clp" />
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Sin límite</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <footer className="border-t border-gray-200 px-4 py-3 text-sm font-semibold">
        {visible.length} de {rows?.length ?? 0} productores
      </footer>

      <div className="hidden">
        <ProducersPrint ref={printRef} seasonLabel={seasonLabel} filtersLabel={filtersLabel} rows={visible} />
      </div>
    </section>
  );
}
