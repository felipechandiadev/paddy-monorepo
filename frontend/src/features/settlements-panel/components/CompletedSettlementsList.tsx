'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchSettlements } from '@/features/finances/actions/finances.action';
import type { Settlement } from '@/features/finances/types/finances.types';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';
import { formatDay, formatKg, formatMoney, paddyKgOf, settlementDay } from '../format';

export interface CompletedSettlementsQuery {
  expectedCount: number;
  seasonId?: number;
  seasonLabel: string;
}

const PAGE_SIZE = 200;

export function CompletedSettlementsList({
  expectedCount,
  seasonId,
  seasonLabel,
  selectedId,
  onSelect,
  onClose,
}: CompletedSettlementsQuery & {
  selectedId?: number;
  onSelect: (settlement: Settlement) => void;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<Settlement[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const all: Settlement[] = [];
      let total = 0;
      let page = 1;
      do {
        const result = await fetchSettlements({
          status: 'completed',
          seasonId,
          page,
          limit: PAGE_SIZE,
          sortField: 'settledAt',
          sort: 'desc',
        });
        if (result.data.length === 0) break;
        all.push(...result.data);
        total = result.total;
        page += 1;
      } while (all.length < total);
      setRows(all);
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

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows
      .filter((row) => {
        const day = settlementDay(row);
        if (from && day < from) return false;
        if (to && day > to) return false;
        if (!term) return true;
        return [row.id, row.producer?.name, row.producer?.rut].join(' ').toLowerCase().includes(term);
      })
      .sort((a, b) => settlementDay(b).localeCompare(settlementDay(a)) || b.id - a.id);
  }, [rows, search, from, to]);

  const totalAmount = filtered.reduce((sum, row) => sum + (Number(row.liquidationTotal) || 0), 0);
  const totalKg = filtered.reduce((sum, row) => sum + paddyKgOf(row), 0);
  const nothingToExport = loading || failed || filtered.length === 0;

  const handleExport = async () => {
    setExporting(true);
    try {
      const ExcelJS = (await import('exceljs')).default;
      const workbook = new ExcelJS.Workbook();
      const sheet = workbook.addWorksheet('Liquidaciones completadas', { views: [{ state: 'frozen', ySplit: 1 }] });
      sheet.columns = [
        { header: 'N°', key: 'id', width: 8 },
        { header: 'Fecha', key: 'date', width: 12 },
        { header: 'Productor', key: 'producer', width: 40 },
        { header: 'RUT', key: 'rut', width: 14 },
        { header: 'Temporada', key: 'season', width: 18 },
        { header: 'Recepciones', key: 'receptions', width: 13 },
        { header: 'Paddy neto (kg)', key: 'kg', width: 17, style: { numFmt: '#,##0' } },
        { header: 'Anticipos ($)', key: 'advances', width: 16, style: { numFmt: '$#,##0' } },
        { header: 'Intereses ($)', key: 'interest', width: 16, style: { numFmt: '$#,##0' } },
        { header: 'Total liquidación ($)', key: 'total', width: 20, style: { numFmt: '$#,##0' } },
      ];
      sheet.getRow(1).font = { bold: true };
      for (const row of filtered) {
        sheet.addRow({
          id: row.id,
          date: formatDay(settlementDay(row)),
          producer: row.producer?.name ?? '',
          rut: formatChileanRut(row.producer?.rut ?? ''),
          season: row.season?.name ?? seasonLabel,
          receptions: row.totalReceptions,
          kg: paddyKgOf(row),
          advances: row.totalAdvances,
          interest: row.interestTotal,
          total: row.liquidationTotal,
        });
      }
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download = 'liquidaciones-completadas.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const inputClass = 'rounded-lg border border-gray-300 px-3 py-2 text-sm';

  return (
    <section
      aria-label="Liquidaciones completadas"
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="border-b border-gray-200 p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Liquidaciones completadas</h2>
            <p className="text-sm text-gray-500">{seasonLabel}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar columna" className="font-semibold">
            <span className="text-sm text-sky-700 md:hidden">← Volver</span>
            <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
          </button>
        </div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="flex flex-wrap gap-x-4 text-lg font-semibold">
            <span>{formatKg(loading || failed ? expectedCount : filtered.length)} liquidaciones</span>
            {!loading && !failed && <span>{formatKg(totalKg)} kg</span>}
            {!loading && !failed && <span className="text-emerald-700">{formatMoney(totalAmount)}</span>}
          </p>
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
        </div>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por N°, productor o RUT"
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
        </div>
      </header>

      <div className="flex-1 overflow-auto px-2">
        {loading ? (
          <p className="p-6 text-center text-sm text-gray-500">Cargando liquidaciones…</p>
        ) : failed ? (
          <div className="p-6 text-center text-sm text-rose-700">
            <p>No se pudieron cargar las liquidaciones.</p>
            <button type="button" onClick={() => void load()} className="mt-2 font-semibold underline">
              Reintentar
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">No hay liquidaciones para mostrar.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 border-b border-gray-200 bg-white text-xs uppercase text-gray-500">
              <tr>
                <th className="px-2 py-2">N°</th>
                <th className="px-2 py-2">Fecha</th>
                <th className="px-2 py-2">Productor</th>
                <th className="px-2 py-2 text-right">Paddy neto (kg)</th>
                <th className="px-2 py-2 text-right">Total liquidación</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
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
                  <td className="whitespace-nowrap px-2 py-2">{formatDay(settlementDay(row))}</td>
                  <td className="px-2 py-2">{row.producer?.name ?? `Productor ${row.producerId}`}</td>
                  <td className="px-2 py-2 text-right">{formatKg(paddyKgOf(row))}</td>
                  <td className="whitespace-nowrap px-2 py-2 text-right">{formatMoney(row.liquidationTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
