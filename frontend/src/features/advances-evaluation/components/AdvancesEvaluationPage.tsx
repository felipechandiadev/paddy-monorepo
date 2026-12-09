'use client';

import React from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdvanceSeasonOption } from '@/features/finances/types/finances.types';
import { fetchAdvancesEvaluation } from '../actions/evaluation.action';
import type { AdvancesEvaluation, AgingBucket, EvaluationScope, EvaluationSummary } from '../types';

const clp = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  maximumFractionDigits: 0,
});
const num = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat('es-CL', { style: 'percent', maximumFractionDigits: 1 });

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const monthLabel = (key: string) => {
  const [year, month] = key.split('-');
  return `${MONTHS[Number(month) - 1]} ${year.slice(2)}`;
};

const ALERT_KEY = 'advances-eval-alert-days';
const COLORS = { normal: '#3b82f6', alert: '#f59e0b', muted: '#cbd5e1' };

function Delta({ now, before, inverse = false }: { now: number; before?: number; inverse?: boolean }) {
  if (before === undefined || before === 0) return null;
  const change = (now - before) / before;
  if (Math.abs(change) < 0.005) return <span className="text-xs text-gray-400">igual que la anterior</span>;
  const up = change > 0;
  const bad = inverse ? up : false;
  return (
    <span className={`text-xs ${bad ? 'text-amber-600' : 'text-gray-500'}`}>
      {up ? '▲' : '▼'} {pct.format(Math.abs(change))} vs. temporada anterior
    </span>
  );
}

function Indicator({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-gray-900">{value}</p>
      <div className="mt-1 min-h-4">{extra}</div>
    </div>
  );
}

function Panel({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
      {subtitle && <p className="mb-3 text-sm text-gray-500">{subtitle}</p>}
      {children}
    </section>
  );
}

export default function AdvancesEvaluationPage({
  seasons,
  initialScope,
}: {
  seasons: AdvanceSeasonOption[];
  initialScope?: EvaluationScope;
}) {
  const initial: EvaluationScope = initialScope ?? seasons.find((s) => s.isActive)?.id ?? 'historico';
  const [scope, setScope] = React.useState<EvaluationScope>(initial);
  const [bucket, setBucket] = React.useState<AgingBucket | null>(null);
  const [alertDays, setAlertDays] = React.useState(90);
  const [data, setData] = React.useState<AdvancesEvaluation | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const saved = Number(window.localStorage.getItem(ALERT_KEY));
    if (Number.isFinite(saved) && saved > 0) setAlertDays(saved);
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchAdvancesEvaluation(
      scope,
      bucket ? { fromDays: bucket.fromDays, toDays: bucket.toDays } : undefined,
    ).then((result) => {
      if (cancelled) return;
      if (result.success) {
        setData(result.data);
        setError(null);
      } else {
        setError(result.error);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [scope, bucket]);

  const changeScope = (value: string) => {
    setBucket(null);
    setScope(value === 'historico' ? 'historico' : Number(value));
  };

  const changeAlert = (value: number) => {
    const safe = Math.max(1, Math.round(value) || 1);
    setAlertDays(safe);
    window.localStorage.setItem(ALERT_KEY, String(safe));
  };

  const exportExcel = async () => {
    if (!data) return;
    const ExcelJS = (await import('exceljs')).default;
    const book = new ExcelJS.Workbook();
    const sheet = (name: string, columns: string[], rows: (string | number)[][]) => {
      const ws = book.addWorksheet(name);
      ws.addRow(columns).font = { bold: true };
      rows.forEach((row) => ws.addRow(row));
      ws.columns.forEach((c) => (c.width = 22));
    };
    sheet('Antigüedad', ['Tramo', 'Anticipos', 'Monto'], data.aging.map((b) => [b.label, b.count, b.amount]));
    sheet('Concentración', ['Productor', 'RUT', 'Anticipos', 'Capital', '% de la cartera'],
      data.concentration.rows.map((r) => [r.name, r.rut, r.count, r.capital, Number((r.share * 100).toFixed(1))]));
    sheet('Intereses por productor', ['Productor', 'RUT', 'Capital', 'Interés devengado'],
      data.cost.byProducer.map((r) => [r.name, r.rut, r.capital, r.interest]));
    sheet('Intereses por mes', ['Mes', 'Interés'], data.cost.byMonth.map((m) => [monthLabel(m.month), m.interest]));
    sheet('Inconsistencias', ['Anticipo', 'Productor', 'Monto', 'Observación'],
      data.cost.inconsistencies.map((i) => [i.advanceId, i.producerName, i.amount, i.issue]));
    const buffer = await book.xlsx.writeBuffer();
    const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'evaluacion-anticipos.xlsx';
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary: EvaluationSummary | undefined = data?.summary;
  const before = data?.previousSummary ?? undefined;

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/paddy/finances/advances" className="text-sm text-sky-700 hover:underline">
            ← Volver a Anticipos
          </Link>
          <h1 className="text-2xl font-semibold text-gray-900">Evaluación de anticipos</h1>
          <p className="text-sm text-gray-500">Cartera de anticipos vigentes (pagados y aún no descontados en una liquidación).</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm text-gray-600">
            Temporada{' '}
            <select
              value={scope === 'historico' ? 'historico' : String(scope)}
              onChange={(e) => changeScope(e.target.value)}
              className="ml-1 rounded-lg border border-gray-300 bg-white px-2 py-1.5 text-sm"
            >
              {seasons.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
              <option value="historico">Histórico</option>
            </select>
          </label>
          <label className="text-sm text-gray-600">
            Alerta desde{' '}
            <input
              type="number"
              min={1}
              value={alertDays}
              onChange={(e) => changeAlert(Number(e.target.value))}
              className="ml-1 w-16 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
            />{' '}
            días
          </label>
          <button
            type="button"
            onClick={exportExcel}
            disabled={!data}
            className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Exportar a Excel
          </button>
        </div>
      </header>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      {data && summary && (
        <div className={loading ? 'space-y-5 opacity-60 transition-opacity' : 'space-y-5 transition-opacity'}>
          {/* 1. Salud de la cartera */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicator label="Capital vigente" value={clp.format(summary.capital)}
              extra={<Delta now={summary.capital} before={before?.capital} inverse />} />
            <Indicator label="Intereses devengados" value={clp.format(summary.interest)}
              extra={<Delta now={summary.interest} before={before?.interest} inverse />} />
            <Indicator label="Productores con anticipo" value={num.format(summary.producers)}
              extra={<span className="text-xs text-gray-500">{num.format(summary.count)} anticipos vigentes</span>} />
            <Indicator label="Antigüedad promedio ponderada" value={`${num.format(summary.averageAgeDays)} días`}
              extra={<Delta now={summary.averageAgeDays} before={before?.averageAgeDays} inverse />} />
          </div>

          {/* 2. Antigüedad */}
          <Panel title="Antigüedad" subtitle="Haz clic en una barra para filtrar los paneles de costo y concentración. Las barras en naranja superan el umbral de alerta.">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.aging} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" />
                  <YAxis tickFormatter={(v) => `${Math.round(v / 1_000_000)} M`} />
                  <Tooltip
                    formatter={(value, _name, item) => [
                      `${clp.format(Number(value))} (${(item.payload as AgingBucket).count} anticipos)`,
                      'Monto',
                    ]}
                  />
                  <Bar dataKey="amount" radius={[6, 6, 0, 0]} cursor="pointer"
                    onClick={(entry) => {
                      const clicked = entry as unknown as AgingBucket;
                      setBucket((current) => (current?.key === clicked.key ? null : clicked));
                    }}>
                    {data.aging.map((b) => {
                      const isAlert = b.fromDays >= alertDays;
                      const dim = bucket && bucket.key !== b.key;
                      return <Cell key={b.key} fill={dim ? COLORS.muted : isAlert ? COLORS.alert : COLORS.normal} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {bucket && (
              <p className="mt-2 text-sm text-gray-600">
                Filtrando: <strong>{bucket.label}</strong>{' '}
                <button type="button" className="text-sky-700 hover:underline" onClick={() => setBucket(null)}>
                  quitar filtro
                </button>
              </p>
            )}
          </Panel>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* 3. Costo financiero */}
            <Panel title="Costo financiero" subtitle="Intereses devengados por mes y proyección si no se liquida.">
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.cost.byMonth.map((m) => ({ ...m, label: monthLabel(m.month) }))}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" />
                    <YAxis tickFormatter={(v) => `${Math.round(v / 1000)} mil`} />
                    <Tooltip formatter={(v) => [clp.format(Number(v)), 'Interés']} />
                    <Bar dataKey="interest" fill={COLORS.normal} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-sm">
                {data.cost.projection.map((p) => (
                  <div key={p.days} className="rounded-xl bg-gray-50 px-2 py-2">
                    <p className="text-xs text-gray-500">{p.days === 0 ? 'Hoy' : `+${p.days} días`}</p>
                    <p className="font-semibold text-gray-900">{clp.format(p.interest)}</p>
                  </div>
                ))}
              </div>
              {data.cost.inconsistencies.length > 0 && (
                <div className="mt-4">
                  <p className="text-sm font-medium text-amber-700">
                    {data.cost.inconsistencies.length} observaciones en los anticipos
                  </p>
                  <ul className="mt-1 max-h-32 space-y-1 overflow-auto text-sm text-gray-600">
                    {data.cost.inconsistencies.map((i, index) => (
                      <li key={`${i.advanceId}-${index}`}>
                        #{i.advanceId} · {i.producerName} · {clp.format(i.amount)} — {i.issue}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Panel>

            {/* 4. Concentración */}
            <Panel title="Concentración por productor"
              subtitle={`Los 5 mayores concentran ${pct.format(data.concentration.top5Share)} del capital vigente.`}>
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-white text-left text-gray-500">
                    <tr>
                      <th className="py-1 pr-2">Productor</th>
                      <th className="py-1 pr-2 text-right">Capital</th>
                      <th className="py-1 pr-2 text-right">Interés</th>
                      <th className="py-1 w-32">% cartera</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.concentration.rows.map((row) => {
                      const interest = data.cost.byProducer.find((p) => p.producerId === row.producerId)?.interest ?? 0;
                      return (
                        <tr key={row.producerId} className="border-t border-gray-100">
                          <td className="py-1.5 pr-2">
                            <Link href={`/paddy/finances/advances?producerId=${row.producerId}`} className="text-sky-700 hover:underline">
                              {row.name}
                            </Link>
                          </td>
                          <td className="py-1.5 pr-2 text-right">{clp.format(row.capital)}</td>
                          <td className="py-1.5 pr-2 text-right">{clp.format(interest)}</td>
                          <td className="py-1.5">
                            <div className="flex items-center gap-2">
                              <div className="h-2 flex-1 rounded-full bg-gray-100">
                                <div className="h-2 rounded-full bg-sky-500" style={{ width: `${Math.min(100, row.share * 100)}%` }} />
                              </div>
                              <span className="w-12 text-right text-xs text-gray-600">{pct.format(row.share)}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {data.concentration.rows.length === 0 && (
                  <p className="py-6 text-center text-sm text-gray-500">No hay anticipos vigentes en este filtro.</p>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {!data && loading && <p className="text-sm text-gray-500">Cargando evaluación…</p>}
    </div>
  );
}
