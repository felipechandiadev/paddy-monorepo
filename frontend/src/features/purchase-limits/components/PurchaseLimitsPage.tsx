'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import * as limitActions from '../actions/limits.action';
import { formatQuantity, formatPercent } from '../format';
import type { LimitOverview, LimitRow, LimitSettings, LimitUnit } from '../types';
import TrafficLight from './TrafficLight';

export interface SeasonChoice {
  id: number;
  name: string;
  isActive?: boolean;
}

type Actions = Pick<
  typeof limitActions,
  | 'fetchLimitOverview'
  | 'savePurchaseLimit'
  | 'removePurchaseLimit'
  | 'saveLimitSettings'
  | 'copyPurchaseLimits'
>;

interface Props {
  seasons: SeasonChoice[];
  actions?: Actions;
}

const inputClass = 'rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm';
const buttonClass =
  'rounded-lg bg-sky-700 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-40';

export default function PurchaseLimitsPage({ seasons, actions = limitActions }: Props) {
  const { isAdmin } = usePermissions();
  const [seasonId, setSeasonId] = useState(
    () => (seasons.find((season) => season.isActive) ?? seasons[0])?.id ?? 0,
  );
  const [overview, setOverview] = useState<LimitOverview | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [onlyLimited, setOnlyLimited] = useState(false);
  const [showHistoric, setShowHistoric] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    void actions.fetchLimitOverview(seasonId).then((response) => {
      if (cancelled) return;
      if (response.success) setOverview(response.data);
      else setMessage({ error: true, text: response.error });
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, version, actions]);

  /** Ejecuta un cambio, muestra el resultado y vuelve a leer la tabla. */
  const run = useCallback(
    async (change: Promise<{ success: boolean; error?: string }>, done: string) => {
      setMessage(null);
      const response = await change;
      setMessage(
        response.success
          ? { error: false, text: done }
          : { error: true, text: response.error ?? 'No se pudo guardar' },
      );
      if (response.success) setVersion((current) => current + 1);
    },
    [],
  );

  if (seasons.length === 0) {
    return <p className="text-gray-600">Primero crea una temporada.</p>;
  }

  const current = overview?.seasonId === seasonId ? overview : null;
  const term = search.trim().toLowerCase();
  const rows = (current?.rows ?? []).filter(
    (row) =>
      (!onlyLimited || row.limit) &&
      (!term || `${row.name} ${row.rut}`.toLowerCase().includes(term)),
  );
  const limited = current?.rows.filter((row) => row.limit).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold">
          Temporada
          <select
            value={seasonId}
            onChange={(event) => {
              setSeasonId(Number(event.target.value));
              setMessage(null);
            }}
            className={inputClass}
          >
            {seasons.map((season) => (
              <option key={season.id} value={season.id}>
                {season.name}
              </option>
            ))}
          </select>
        </label>
        {isAdmin && seasons.length > 1 && (
          <CopyForm
            key={seasonId}
            seasons={seasons.filter((season) => season.id !== seasonId)}
            onCopy={async (fromSeasonId) => {
              setMessage(null);
              const response = await actions.copyPurchaseLimits(seasonId, fromSeasonId);
              if (!response.success) {
                setMessage({ error: true, text: response.error });
                return;
              }
              setMessage({ error: false, text: `Límites copiados: ${response.data.copied}` });
              setVersion((value) => value + 1);
            }}
          />
        )}
      </div>

      {isAdmin && current && (
        <SettingsForm
          key={`${current.settings.warningPct}-${current.settings.dangerPct}-${current.settings.defaultUnit}`}
          settings={current.settings}
          onSave={(settings) => run(actions.saveLimitSettings(settings), 'Semáforo actualizado')}
        />
      )}

      {message && (
        <p role="status" className={`text-sm font-semibold ${message.error ? 'text-red-700' : 'text-emerald-700'}`}>
          {message.text}
        </p>
      )}

      <section className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 p-4 text-sm">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar productor o RUT"
            className={`min-w-64 flex-1 ${inputClass}`}
          />
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={onlyLimited} onChange={(e) => setOnlyLimited(e.target.checked)} />
            Solo con límite ({limited})
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showHistoric} onChange={(e) => setShowHistoric(e.target.checked)} />
            Mostrar histórico
          </label>
        </div>

        {!current ? (
          <p className="p-6 text-center text-sm text-gray-500">Cargando productores…</p>
        ) : rows.length === 0 ? (
          <p className="p-6 text-center text-sm text-gray-500">No hay productores para mostrar.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Productor</th>
                  <th className="px-3 py-2 text-right">Entregado (kg)</th>
                  <th className="px-3 py-2 text-right">Entregado ($ sin IVA)</th>
                  {showHistoric && <th className="px-3 py-2 text-right">Histórico (kg)</th>}
                  {showHistoric && <th className="px-3 py-2 text-right">Histórico ($)</th>}
                  <th className="px-3 py-2">Límite de la temporada</th>
                  <th className="px-4 py-2">Uso</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <ProducerRow
                    key={`${seasonId}-${row.producerId}-${row.limit?.unit}-${row.limit?.amount}`}
                    row={row}
                    defaultUnit={current.settings.defaultUnit}
                    editable={isAdmin}
                    showHistoric={showHistoric}
                    onSave={(unit, amount) =>
                      run(
                        actions.savePurchaseLimit(seasonId, row.producerId, { unit, amount }),
                        `Límite de ${row.name} guardado`,
                      )
                    }
                    onRemove={() =>
                      run(
                        actions.removePurchaseLimit(seasonId, row.producerId),
                        `Límite de ${row.name} quitado`,
                      )
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function ProducerRow({
  row,
  defaultUnit,
  editable,
  showHistoric,
  onSave,
  onRemove,
}: {
  row: LimitRow;
  defaultUnit: LimitUnit;
  editable: boolean;
  showHistoric: boolean;
  onSave: (unit: LimitUnit, amount: number) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const [unit, setUnit] = useState<LimitUnit>(row.limit?.unit ?? defaultUnit);
  const [digits, setDigits] = useState(row.limit ? String(Math.round(row.limit.amount)) : '');
  const [busy, setBusy] = useState(false);

  const amount = Number(digits);
  const changed =
    amount > 0 && (!row.limit || unit !== row.limit.unit || amount !== Math.round(row.limit.amount));

  const apply = async (change: () => Promise<void>) => {
    setBusy(true);
    await change();
    setBusy(false);
  };

  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-2">
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-gray-500">{row.rut}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">{formatQuantity(row.usedKg, 'kg')}</td>
      <td className="whitespace-nowrap px-3 py-2 text-right">{formatQuantity(row.usedAmount, 'clp')}</td>
      {showHistoric && (
        <td className="whitespace-nowrap px-3 py-2 text-right">{formatQuantity(row.historicKg, 'kg')}</td>
      )}
      {showHistoric && (
        <td className="whitespace-nowrap px-3 py-2 text-right">{formatQuantity(row.historicAmount, 'clp')}</td>
      )}
      <td className="px-3 py-2">
        {editable ? (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (changed) void apply(() => onSave(unit, amount));
            }}
          >
            <input
              inputMode="numeric"
              value={digits ? amount.toLocaleString('es-CL') : ''}
              onChange={(event) => setDigits(event.target.value.replace(/\D/g, '').slice(0, 12))}
              placeholder="Sin límite"
              aria-label={`Límite de ${row.name}`}
              className={`w-36 text-right ${inputClass}`}
            />
            <select
              value={unit}
              onChange={(event) => setUnit(event.target.value as LimitUnit)}
              aria-label={`Unidad del límite de ${row.name}`}
              className={inputClass}
            >
              <option value="kg">kg</option>
              <option value="clp">$</option>
            </select>
            <button type="submit" disabled={!changed || busy} className={buttonClass}>
              Guardar
            </button>
            {row.limit && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void apply(onRemove)}
                title="Quitar límite"
                aria-label={`Quitar límite de ${row.name}`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-gray-500 hover:bg-red-50 hover:text-red-700"
              >
                <span className="material-symbols-outlined text-xl" aria-hidden>
                  delete
                </span>
              </button>
            )}
          </form>
        ) : (
          <span>{row.limit ? formatQuantity(row.limit.amount, row.limit.unit) : 'Sin límite'}</span>
        )}
      </td>
      <td className="px-4 py-2">
        {row.level && row.percent !== null && (
          <span className="flex items-center gap-2">
            <TrafficLight level={row.level} percent={row.percent} />
            {formatPercent(row.percent)}
          </span>
        )}
      </td>
    </tr>
  );
}

function SettingsForm({
  settings,
  onSave,
}: {
  settings: LimitSettings;
  onSave: (settings: LimitSettings) => void;
}) {
  const [warningPct, setWarning] = useState(String(settings.warningPct));
  const [dangerPct, setDanger] = useState(String(settings.dangerPct));
  const [defaultUnit, setUnit] = useState(settings.defaultUnit);

  return (
    <form
      className="flex flex-wrap items-end gap-4 rounded-xl border border-gray-200 bg-white p-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ warningPct: Number(warningPct), dangerPct: Number(dangerPct), defaultUnit });
      }}
    >
      <label className="flex flex-col gap-1 font-semibold">
        Amarillo desde (%)
        <input type="number" min={1} max={99} required value={warningPct} onChange={(e) => setWarning(e.target.value)} className={`w-32 ${inputClass}`} />
      </label>
      <label className="flex flex-col gap-1 font-semibold">
        Rojo desde (%)
        <input type="number" min={2} max={100} required value={dangerPct} onChange={(e) => setDanger(e.target.value)} className={`w-32 ${inputClass}`} />
      </label>
      <label className="flex flex-col gap-1 font-semibold">
        Unidad por defecto
        <select value={defaultUnit} onChange={(e) => setUnit(e.target.value as LimitUnit)} className={inputClass}>
          <option value="kg">Kilos</option>
          <option value="clp">Pesos</option>
        </select>
      </label>
      <button type="submit" className={buttonClass}>
        Guardar semáforo
      </button>
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-600">
        <Legend level="ok" text={`Menos de ${settings.warningPct}%`} />
        <Legend level="warning" text={`${settings.warningPct}% a menos de ${settings.dangerPct}%`} />
        <Legend level="danger" text={`${settings.dangerPct}% a 100%`} />
        <Legend level="exceeded" text="Sobre 100%" />
      </p>
    </form>
  );
}

function Legend({ level, text }: { level: 'ok' | 'warning' | 'danger' | 'exceeded'; text: string }) {
  const sample = { ok: 0, warning: 70, danger: 90, exceeded: 101 }[level];
  return (
    <span className="flex items-center gap-1">
      <TrafficLight level={level} percent={sample} />
      {text}
    </span>
  );
}

function CopyForm({
  seasons,
  onCopy,
}: {
  seasons: SeasonChoice[];
  onCopy: (fromSeasonId: number) => Promise<void>;
}) {
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex items-end gap-2">
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Copiar límites desde
        <select value={from} onChange={(event) => setFrom(event.target.value)} className={inputClass}>
          <option value="">Elegir temporada</option>
          {seasons.map((season) => (
            <option key={season.id} value={season.id}>
              {season.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={!from || busy}
        onClick={async () => {
          setBusy(true);
          await onCopy(Number(from));
          setBusy(false);
        }}
        className={buttonClass}
      >
        Copiar
      </button>
    </div>
  );
}
