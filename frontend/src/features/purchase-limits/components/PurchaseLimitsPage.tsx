'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import IconButton from '@/shared/components/ui/IconButton/IconButton';
import Select from '@/shared/components/ui/Select/Select';
import Switch from '@/shared/components/ui/Switch/Switch';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import {
  copyPurchaseLimits,
  fetchLastBulk,
  fetchLimitOverview,
  removePurchaseLimit,
  saveLimitSettings,
  savePurchaseLimit,
  undoBulkLimits,
} from '../actions/limits.action';
import { notifyLimitsChanged } from '../events';
import { formatPercent, formatQuantity } from '../format';
import type { BulkLastBatch, LimitAmounts, LimitOverview, LimitRow, LimitSettings } from '../types';
import BulkAssignDialog from './BulkAssignDialog';
import LimitInput from './LimitInput';
import TrafficLight, { LEVEL_COLOR } from './TrafficLight';
import { useLimitDraft } from './useLimitDraft';

export interface SeasonChoice {
  id: number;
  name: string;
  isActive?: boolean;
}

export default function PurchaseLimitsPage({ seasons }: { seasons: SeasonChoice[] }) {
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
  const [showBulk, setShowBulk] = useState(false);
  const [lastBulk, setLastBulk] = useState<BulkLastBatch | null>(null);

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    void fetchLimitOverview(seasonId).then((response) => {
      if (cancelled) return;
      if (response.success) setOverview(response.data);
      else setMessage({ error: true, text: response.error });
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, version]);

  useEffect(() => {
    if (!seasonId || !isAdmin) return;
    let cancelled = false;
    void fetchLastBulk(seasonId).then((response) => {
      if (!cancelled) setLastBulk(response.success ? response.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, isAdmin, version]);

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
      if (response.success) {
        setVersion((current) => current + 1);
        notifyLimitsChanged();
      }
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
      (!onlyLimited || row.kg || row.clp) &&
      (!term || `${row.name} ${row.rut}`.toLowerCase().includes(term)),
  );
  const limited = current?.rows.filter((row) => row.kg || row.clp).length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-6">
        <div className="w-64">
          <Select
            label="Temporada"
            options={seasons.map((season) => ({ id: season.id, label: season.name }))}
            value={seasonId}
            onChange={(value) => {
              if (value === null) return;
              setSeasonId(Number(value));
              setMessage(null);
            }}
          />
        </div>
        {isAdmin && (
          <Button type="button" onClick={() => setShowBulk(true)}>
            Asignar a todos
          </Button>
        )}
        {isAdmin && lastBulk && (
          <Button
            type="button"
            variant="outlined"
            onClick={() => {
              if (window.confirm(`¿Deshacer la última asignación masiva (${lastBulk.count} productores)?`)) {
                void run(undoBulkLimits(seasonId), 'Asignación masiva deshecha');
              }
            }}
          >
            Deshacer última asignación
          </Button>
        )}
        {isAdmin && seasons.length > 1 && (
          <CopyForm
            key={seasonId}
            seasons={seasons.filter((season) => season.id !== seasonId)}
            onCopy={async (fromSeasonId) => {
              setMessage(null);
              const response = await copyPurchaseLimits(seasonId, fromSeasonId);
              if (!response.success) {
                setMessage({ error: true, text: response.error });
                return;
              }
              setMessage({ error: false, text: `Límites copiados: ${response.data.copied}` });
              setVersion((value) => value + 1);
              notifyLimitsChanged();
            }}
          />
        )}
      </div>

      {showBulk && (
        <BulkAssignDialog
          seasonId={seasonId}
          seasonName={seasons.find((season) => season.id === seasonId)?.name ?? ''}
          baseSeasons={seasons.filter((season) => season.id !== seasonId)}
          onClose={() => setShowBulk(false)}
          onApplied={(applied) => {
            setShowBulk(false);
            setMessage({ error: false, text: `Límites asignados: ${applied}` });
            setVersion((value) => value + 1);
            notifyLimitsChanged();
          }}
        />
      )}

      {isAdmin && current && (
        <SettingsForm
          key={`${current.settings.warningPct}-${current.settings.dangerPct}`}
          settings={current.settings}
          onSave={(settings) => run(saveLimitSettings(settings), 'Semáforo actualizado')}
        />
      )}

      {message && <Alert variant={message.error ? 'error' : 'success'}>{message.text}</Alert>}

      <section className="rounded-xl border border-gray-200 bg-white">
        <div className="flex flex-wrap items-center gap-6 border-b border-gray-200 p-4">
          <div className="min-w-64 flex-1">
            <TextField
              label="Buscar productor o RUT"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              startIcon="search"
            />
          </div>
          <Switch label={`Solo con límite (${limited})`} labelPosition="right" checked={onlyLimited} onChange={setOnlyLimited} />
          <Switch label="Mostrar histórico" labelPosition="right" checked={showHistoric} onChange={setShowHistoric} />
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
                  <th className="px-3 py-2 text-right">Entregado</th>
                  {showHistoric && <th className="px-3 py-2 text-right">Histórico</th>}
                  <th className="px-3 py-2">Límite en kilos</th>
                  <th className="px-3 py-2">Límite en pesos (sin IVA)</th>
                  <th className="px-4 py-2">Uso</th>
                  {isAdmin && <th className="px-4 py-2" />}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <ProducerRow
                    key={`${seasonId}-${row.producerId}-${row.kg?.limit}-${row.clp?.limit}`}
                    row={row}
                    editable={isAdmin}
                    showHistoric={showHistoric}
                    onSave={(amounts) =>
                      run(
                        savePurchaseLimit(seasonId, row.producerId, amounts),
                        `Límites de ${row.name} guardados`,
                      )
                    }
                    onRemove={() =>
                      run(
                        removePurchaseLimit(seasonId, row.producerId),
                        `Límites de ${row.name} quitados`,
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
  editable,
  showHistoric,
  onSave,
  onRemove,
}: {
  row: LimitRow;
  editable: boolean;
  showHistoric: boolean;
  onSave: (amounts: LimitAmounts) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const draft = useLimitDraft(row);
  const [busy, setBusy] = useState(false);

  const apply = async (change: () => Promise<void>) => {
    setBusy(true);
    await change();
    setBusy(false);
  };
  const save = () => {
    if (draft.changed && !busy) void apply(() => onSave(draft.amounts));
  };

  const quantities = (kg: number, amount: number) => (
    <>
      <span className="block">{formatQuantity(kg, 'kg')}</span>
      <span className="block text-gray-500">{formatQuantity(amount, 'clp')}</span>
    </>
  );

  const field = (kind: 'kg' | 'clp') => {
    const meter = row[kind];
    if (!editable) return meter ? formatQuantity(meter.limit, kind) : 'Sin límite';
    return (
      <form
        className="w-40"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <LimitInput
          compact
          label={kind === 'kg' ? 'Kilos' : 'Pesos'}
          digits={kind === 'kg' ? draft.kgDigits : draft.clpDigits}
          onChange={kind === 'kg' ? draft.setKg : draft.setClp}
          disabled={busy}
          data-test-id={`row-${kind}-${row.producerId}`}
        />
      </form>
    );
  };

  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-2">
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-gray-500">{row.rut}</span>
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-right">{quantities(row.usedKg, row.usedAmount)}</td>
      {showHistoric && (
        <td className="whitespace-nowrap px-3 py-2 text-right">
          {quantities(row.historicKg, row.historicAmount)}
        </td>
      )}
      <td className="px-3 py-2">{field('kg')}</td>
      <td className="px-3 py-2">{field('clp')}</td>
      <td className="whitespace-nowrap px-4 py-2">
        {(row.kg || row.clp) && (
          <span className="flex items-center gap-2">
            <TrafficLight kg={row.kg} clp={row.clp} />
            <span className="text-xs">
              {row.kg ? formatPercent(row.kg.percent) : '—'} · {row.clp ? formatPercent(row.clp.percent) : '—'}
            </span>
          </span>
        )}
      </td>
      {editable && (
        <td className="px-4 py-2">
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" disabled={!draft.changed || busy} onClick={save}>
              Guardar
            </Button>
            {(row.kg || row.clp) && (
              <IconButton
                icon="delete"
                variant="text"
                disabled={busy}
                onClick={() => void apply(onRemove)}
                ariaLabel={`Quitar límites de ${row.name}`}
              />
            )}
          </div>
        </td>
      )}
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
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 3);

  const legend = [
    ['ok', `Menos de ${settings.warningPct}%`],
    ['warning', `${settings.warningPct}% a menos de ${settings.dangerPct}%`],
    ['danger', `${settings.dangerPct}% a 100%`],
    ['exceeded', 'Sobre 100%'],
  ] as const;

  return (
    <form
      className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-200 bg-white p-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({ warningPct: Number(warningPct), dangerPct: Number(dangerPct) });
      }}
    >
      <div className="w-40">
        <TextField label="Amarillo desde (%)" value={warningPct} onChange={(e) => setWarning(digits(e.target.value))} inputMode="numeric" required />
      </div>
      <div className="w-40">
        <TextField label="Naranja desde (%)" value={dangerPct} onChange={(e) => setDanger(digits(e.target.value))} inputMode="numeric" required />
      </div>
      <Button type="submit">Guardar semáforo</Button>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-gray-600">
        {legend.map(([level, text]) => (
          <span key={level} className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: LEVEL_COLOR[level] }} aria-hidden />
            {text}
          </span>
        ))}
        <span>Círculo: izquierda kilos, derecha pesos.</span>
      </div>
    </form>
  );
}

function CopyForm({
  seasons,
  onCopy,
}: {
  seasons: SeasonChoice[];
  onCopy: (fromSeasonId: number) => Promise<void>;
}) {
  const [from, setFrom] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <div className="w-64">
        <Select
          label="Copiar límites desde"
          options={seasons.map((season) => ({ id: season.id, label: season.name }))}
          value={from}
          onChange={(value) => setFrom(value === null ? null : Number(value))}
        />
      </div>
      <Button
        type="button"
        variant="outlined"
        disabled={!from}
        loading={busy}
        onClick={async () => {
          if (!from) return;
          setBusy(true);
          await onCopy(from);
          setBusy(false);
        }}
      >
        Copiar
      </Button>
    </div>
  );
}
