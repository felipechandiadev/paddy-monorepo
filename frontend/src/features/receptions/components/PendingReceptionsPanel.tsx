'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { fetchReceptions } from '../actions/fetch.action';
import type { ReceptionListItem } from '../types/receptions.types';

interface Props {
  expectedCount: number;
  seasonId?: number;
  seasonLabel: string;
  onClose: () => void;
}

const PAGE_SIZE = 500;
const numberFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const formatKg = (value: number) => numberFormatter.format(value || 0);

/** Fecha operativa en formato YYYY-MM-DD (la de recepción; si falta, la de creación). */
function isoDay(reception: ReceptionListItem): string {
  if (reception.receptionDate) return String(reception.receptionDate).slice(0, 10);
  const created = new Date(reception.createdAt);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${created.getFullYear()}-${pad(created.getMonth() + 1)}-${pad(created.getDate())}`;
}

const formatDay = (day: string) => day.split('-').reverse().join('-');

function daysSince(day: string): number {
  const [year, month, date] = day.split('-').map(Number);
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((today - Date.UTC(year, month - 1, date)) / 86_400_000));
}

const sumKg = (items: ReceptionListItem[]) =>
  items.reduce((total, item) => total + (item.paddyNeto || 0), 0);

export default function PendingReceptionsPanel({
  expectedCount,
  seasonId,
  seasonLabel,
  onClose,
}: Props) {
  const [rows, setRows] = useState<ReceptionListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [grouped, setGrouped] = useState(false);
  const [selected, setSelected] = useState<ReceptionListItem | null>(null);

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

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selected) setSelected(null);
      else onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, onClose]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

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

  const renderRow = (row: ReceptionListItem) => {
    const day = isoDay(row);
    return (
      <tr
        key={row.id}
        onClick={() => setSelected(row)}
        className={`cursor-pointer border-b border-gray-100 hover:bg-sky-50 ${
          selected?.id === row.id ? 'bg-sky-100' : ''
        }`}
      >
        <td className="px-2 py-2">
          <button type="button" className="font-semibold text-sky-700">
            {row.id}
          </button>
        </td>
        <td className="whitespace-nowrap px-2 py-2">{formatDay(day)}</td>
        <td className="px-2 py-2">{row.producer}</td>
        <td className="px-2 py-2 text-right">{formatKg(row.paddyNeto)}</td>
        <td className="px-2 py-2 text-right">{daysSince(day)}</td>
      </tr>
    );
  };

  const inputClass = 'rounded-lg border border-gray-300 px-3 py-2 text-sm';

  return createPortal(
    <div className="fixed inset-0 z-[60] flex justify-end text-gray-900">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />

      {selected && (
        <ReceptionDetail reception={selected} onClose={() => setSelected(null)} />
      )}

      <section
        role="dialog"
        aria-modal="true"
        aria-label="Recepciones por liquidar"
        className="relative flex h-full w-full flex-col bg-white shadow-xl md:w-[640px]"
      >
        <header className="border-b border-gray-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Recepciones por liquidar</h2>
              <p className="text-sm text-gray-500">{seasonLabel}</p>
            </div>
            <button type="button" onClick={onClose} className="text-sm font-semibold text-sky-700">
              <span className="md:hidden">← Volver</span>
              <span className="hidden text-2xl leading-none text-gray-500 md:inline">×</span>
            </button>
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
                  <th className="px-2 py-2 text-right">Días</th>
                </tr>
              </thead>
              {grouped ? (
                groups.map((group) => (
                  <tbody key={group.producer}>
                    <tr className="bg-gray-100 font-semibold">
                      <td colSpan={3} className="px-2 py-2">
                        {group.producer} · {group.items.length}
                      </td>
                      <td className="px-2 py-2 text-right">{formatKg(group.kg)}</td>
                      <td />
                    </tr>
                    {group.items.map(renderRow)}
                  </tbody>
                ))
              ) : (
                <tbody>{filtered.map(renderRow)}</tbody>
              )}
            </table>
          )}
        </div>

        <footer className="flex justify-between border-t border-gray-200 px-4 py-3 text-sm font-semibold">
          <span>
            {formatKg(filtered.length)} de {formatKg(rows.length)} recepciones
          </span>
          <span>{formatKg(sumKg(filtered))} kg</span>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

function ReceptionDetail({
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
    ['Precio', `$${formatKg(reception.price)}`],
    ['Observación', reception.note || '—'],
  ];

  // En pantallas angostas cubre la lista; en anchas queda a su lado.
  return (
    <aside className="absolute inset-y-0 right-0 z-10 flex w-full flex-col border-r border-gray-200 bg-white shadow-xl md:w-[420px] xl:static">
      <header className="flex items-center justify-between border-b border-gray-200 p-4">
        <h3 className="text-lg font-semibold">Recepción N° {reception.id}</h3>
        <button type="button" onClick={onClose} className="text-sm font-semibold text-sky-700">
          <span className="md:hidden">← Volver</span>
          <span className="hidden text-2xl leading-none text-gray-500 md:inline">×</span>
        </button>
      </header>
      <dl className="flex-1 overflow-auto p-4 text-sm">
        {fields.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 border-b border-gray-100 py-2">
            <dt className="text-gray-500">{label}</dt>
            <dd className="text-right font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
