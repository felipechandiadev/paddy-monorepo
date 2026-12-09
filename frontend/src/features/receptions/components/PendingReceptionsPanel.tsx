'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReactToPrint } from 'react-to-print';
import { fetchLimitOverview } from '@/features/purchase-limits/actions/limits.action';
import TrafficLight from '@/features/purchase-limits/components/TrafficLight';
import type { LimitRow } from '@/features/purchase-limits/types';
import { fetchReceptions } from '../actions/fetch.action';
import type { ReceptionListItem } from '../types/receptions.types';
import { exportPendingReceptions } from '../utils/exportPendingReceptions';
import {
  amountOf,
  formatDay,
  formatKg,
  formatMoney,
  isoDay,
  sumAmount,
  sumKg,
} from '../utils/pendingReceptions';
import PendingReceptionsPrint from './PendingReceptionsPrint';

export interface PendingReceptionsQuery {
  expectedCount: number;
  seasonId?: number;
  seasonLabel: string;
}

interface Props extends PendingReceptionsQuery {
  selectedId?: number;
  onSelect: (reception: ReceptionListItem) => void;
  onClose: () => void;
}

const PAGE_SIZE = 500;
export function PendingReceptionsList({
  expectedCount,
  seasonId,
  seasonLabel,
  selectedId,
  onSelect,
  onClose,
}: Props) {
  const [rows, setRows] = useState<ReceptionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [grouped, setGrouped] = useState(false);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const all: ReceptionListItem[] = [];
      let total = 0;
      let page = 1;
      do {
        const result = await fetchReceptions({
          status: 'analyzed',
          includeDeleted: false,
          includeAnalysis: false,
          seasonId,
          page,
          limit: PAGE_SIZE,
        });
        if (result.data.length === 0) break;
        all.push(...result.data);
        total = result.total;
        page += 1;
      } while (all.length < total);
      setRows(all);
      // fetchReceptions devuelve una lista vacía cuando falla
      setFailed(all.length === 0 && expectedCount > 0);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [seasonId, expectedCount]);

  useEffect(() => {
    void load();
  }, [load]);

  // El límite es por temporada: en Histórico no hay semáforo
  const [limits, setLimits] = useState<{ seasonId: number; byProducer: Map<number, LimitRow> }>();
  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    void fetchLimitOverview(seasonId)
      .then((response) => {
        if (cancelled || !response.success) return;
        const byProducer = new Map(response.data.rows.map((row) => [row.producerId, row]));
        setLimits({ seasonId, byProducer });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [seasonId]);

  const lightFor = (producerId?: number) => {
    const row =
      limits && limits.seasonId === seasonId && producerId
        ? limits.byProducer.get(producerId)
        : undefined;
    if (!row?.level || row.percent === null) return null;
    return (
      <span className="mr-2 inline-flex align-middle">
        <TrafficLight level={row.level} percent={row.percent} />
      </span>
    );
  };

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((row) => {
      const day = isoDay(row);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (!term) return true;
      return [row.id, row.producer, row.rut, row.guide, row.licensePlate]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [rows, search, from, to]);

  const groups = useMemo(() => {
    const byProducer = new Map<string, ReceptionListItem[]>();
    for (const row of filtered) {
      const items = byProducer.get(row.producer);
      if (items) items.push(row);
      else byProducer.set(row.producer, [row]);
    }
    return Array.from(byProducer.entries())
      .map(([producer, items]) => ({ producer, items, kg: sumKg(items) }))
      .sort((a, b) => b.kg - a.kg);
  }, [filtered]);

  const printRef = useRef<HTMLDivElement>(null);
  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: 'Recepciones por liquidar',
    pageStyle: '@page { size: A4 portrait; margin: 12mm; }',
  });

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  const handleExport = async () => {
    setExporting(true);
    setExportError(false);
    try {
      // Agrupado: las filas salen ordenadas por productor, como en pantalla
      const ordered = grouped ? groups.flatMap((group) => group.items) : filtered;
      await exportPendingReceptions(ordered, seasonLabel);
    } catch (error) {
      console.error('Error al exportar recepciones:', error);
      setExportError(true);
    } finally {
      setExporting(false);
    }
  };
  const nothingToExport = loading || failed || filtered.length === 0;

  const filtersLabel = [
    search.trim() && `Búsqueda: "${search.trim()}"`,
    from && `Desde ${formatDay(from)}`,
    to && `Hasta ${formatDay(to)}`,
    grouped && 'Agrupado por productor',
  ]
    .filter(Boolean)
    .join(' · ');

  const toggleGroup = (producer: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(producer)) next.add(producer);
      return next;
    });

  const renderRow = (row: ReceptionListItem) => {
    const day = isoDay(row);
    return (
      <tr
        key={row.id}
        onClick={() => onSelect(row)}
        className={`cursor-pointer border-b border-gray-100 hover:bg-sky-50 ${
          selectedId === row.id ? 'bg-sky-100' : ''
        }`}
      >
        <td className="px-2 py-2">
          <button type="button" className="font-semibold text-sky-700">
            {row.id}
          </button>
        </td>
        <td className="whitespace-nowrap px-2 py-2">{formatDay(day)}</td>
        <td className="px-2 py-2">
          {lightFor(row.producerId)}
          {row.producer}
        </td>
        <td className="px-2 py-2 text-right">{formatKg(row.paddyNeto)}</td>
        <td className="whitespace-nowrap px-2 py-2 text-right">{formatMoney(amountOf(row))}</td>
      </tr>
    );
  };

  const inputClass = 'rounded-lg border border-gray-300 px-3 py-2 text-sm';

  return (
      <section
        aria-label="Recepciones por liquidar"
        className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
      >
        <header className="border-b border-gray-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recepciones por liquidar</h2>
              <p className="text-sm text-gray-500">{seasonLabel}</p>
            </div>
            <CloseButton onClick={onClose} />
          </div>
          <div className="mt-1 flex items-center justify-between gap-3">
              <p className="flex flex-wrap gap-x-4 text-lg font-semibold">
                <span>{formatKg(loading || failed ? expectedCount : rows.length)} pendientes</span>
                {!loading && !failed && <span>{formatKg(sumKg(rows))} kg</span>}
                {!loading && !failed && <span className="text-emerald-700">{formatMoney(sumAmount(rows))}</span>}
              </p>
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
            </div>
          </div>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por N°, productor, RUT, guía o patente"
            className={`mt-3 w-full ${inputClass}`}
          />
          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-1">
              Desde
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
            </label>
            <label className="flex items-center gap-1">
              Hasta
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />
              Agrupar por productor
            </label>
          </div>
        </header>

        <div className="flex-1 overflow-auto px-2">
          {loading ? (
            <p className="p-6 text-center text-sm text-gray-500">Cargando recepciones…</p>
          ) : failed ? (
            <div className="p-6 text-center text-sm text-rose-700">
              <p>No se pudieron cargar las recepciones.</p>
              <button type="button" onClick={() => void load()} className="mt-2 font-semibold underline">
                Reintentar
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">No hay recepciones para mostrar.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 border-b border-gray-200 bg-white text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-2 py-2">N°</th>
                  <th className="px-2 py-2">Fecha</th>
                  <th className="px-2 py-2">Productor</th>
                  <th className="px-2 py-2 text-right">Paddy neto (kg)</th>
                  <th className="px-2 py-2 text-right">Monto</th>
                </tr>
              </thead>
              {grouped ? (
                groups.map((group) => {
                  const isOpen = expanded.has(group.producer);
                  return (
                    <tbody key={group.producer}>
                      <tr
                        onClick={() => toggleGroup(group.producer)}
                        className="cursor-pointer border-b border-gray-200 bg-gray-100 font-semibold hover:bg-gray-200"
                      >
                        <td colSpan={3} className="px-2 py-2">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? 'Contraer' : 'Expandir'} ${group.producer}`}
                            className="mr-2 inline-flex h-5 w-5 items-center justify-center rounded border border-gray-400 bg-white leading-none text-gray-700"
                          >
                            {isOpen ? '−' : '+'}
                          </button>
                          {lightFor(group.items[0]?.producerId)}
                          {group.producer} · {group.items.length}
                        </td>
                        <td className="px-2 py-2 text-right">{formatKg(group.kg)}</td>
                        <td className="whitespace-nowrap px-2 py-2 text-right">
                          {formatMoney(sumAmount(group.items))}
                        </td>
                      </tr>
                      {isOpen && group.items.map(renderRow)}
                    </tbody>
                  );
                })
              ) : (
                <tbody>{filtered.map(renderRow)}</tbody>
              )}
            </table>
          )}
        </div>

        <div className="hidden">
          <PendingReceptionsPrint
            ref={printRef}
            seasonLabel={seasonLabel}
            filtersLabel={filtersLabel}
            rows={filtered}
            groups={grouped ? groups : null}
            expanded={expanded}
          />
        </div>

        <footer className="flex justify-between border-t border-gray-200 px-4 py-3 text-sm font-semibold">
          <span>
            {formatKg(filtered.length)} de {formatKg(rows.length)} recepciones
          </span>
          <span>
            {formatKg(sumKg(filtered))} kg · {formatMoney(sumAmount(filtered))}
          </span>
        </footer>
      </section>
  );
}

function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Cerrar columna" className="font-semibold">
      <span className="text-sm text-sky-700 md:hidden">← Volver</span>
      <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
    </button>
  );
}

export function ReceptionDetail({
  reception,
  onClose,
}: {
  reception: ReceptionListItem;
  onClose: () => void;
}) {
  const fields: [string, string][] = [
    ['Fecha', formatDay(isoDay(reception))],
    ['Productor', reception.producer],
    ['RUT', reception.rut || '—'],
    ['Temporada', reception.season || '—'],
    ['Tipo de arroz', reception.riceType || '—'],
    ['Guía', reception.guide || '—'],
    ['Patente', reception.licensePlate || '—'],
    ['Peso bruto', `${formatKg(reception.grossWeight)} kg`],
    ['Tara', `${formatKg(reception.tare)} kg`],
    ['Peso neto', `${formatKg(reception.netWeight)} kg`],
    ['Descuentos', `${formatKg(reception.totalConDescuentos)} kg`],
    ['Bonificación', `${formatKg(reception.bonusKg ?? 0)} kg`],
    ['Paddy neto', `${formatKg(reception.paddyNeto)} kg`],
    ['Precio por kg', formatMoney(reception.price)],
    ['Monto (sin IVA)', formatMoney(amountOf(reception))],
    ['Observación', reception.note || '—'],
  ];

  return (
    <section
      aria-label={`Recepción ${reception.id}`}
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="flex items-center justify-between border-b border-gray-200 p-4">
        <h3 className="text-lg font-semibold">Recepción N° {reception.id}</h3>
        <CloseButton onClick={onClose} />
      </header>
      <dl className="flex-1 overflow-auto p-4 text-sm">
        {fields.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-gray-100 py-3">
            <dt className="text-gray-500">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
