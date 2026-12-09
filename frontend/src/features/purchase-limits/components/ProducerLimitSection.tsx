'use client';

import { useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import { fetchSeasons } from '@/features/seasons/actions/fetchSeasons.action';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Select from '@/shared/components/ui/Select/Select';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import {
  fetchProducerLimit,
  removePurchaseLimit,
  savePurchaseLimit,
} from '../actions/limits.action';
import { formatPercent, formatQuantity } from '../format';
import type { LimitUnit, ProducerLimit } from '../types';
import TrafficLight from './TrafficLight';

interface Season {
  id: number;
  name: string;
  isActive?: boolean;
}

const UNIT_OPTIONS = [
  { id: 'kg', label: 'Kilos' },
  { id: 'clp', label: 'Pesos' },
];

/** Sección de la ficha del productor. Edita solo el administrador. */
export default function ProducerLimitSection({ producerId }: { producerId: number }) {
  const { isAdmin } = usePermissions();
  const [seasons, setSeasons] = useState<Season[] | null>(null);
  const [seasonId, setSeasonId] = useState(0);
  const [data, setData] = useState<ProducerLimit | null>(null);
  const [version, setVersion] = useState(0);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchSeasons().then((response) => {
      if (cancelled) return;
      const list: Season[] = response.success ? (response.data ?? []) : [];
      setSeasons(list);
      setSeasonId((list.find((season) => season.isActive) ?? list[0])?.id ?? 0);
      if (!response.success) {
        setMessage({ error: true, text: 'No se pudieron cargar las temporadas' });
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    void fetchProducerLimit(seasonId, producerId).then((response) => {
      if (cancelled) return;
      if (response.success) setData(response.data);
      else setMessage({ error: true, text: response.error });
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, producerId, version]);

  const apply = async (change: Promise<{ success: boolean; error?: string }>, done: string) => {
    setMessage(null);
    const response = await change;
    setMessage(
      response.success
        ? { error: false, text: done }
        : { error: true, text: response.error ?? 'No se pudo guardar' },
    );
    if (response.success) setVersion((value) => value + 1);
  };

  const current = data?.seasonId === seasonId ? data : null;
  const row = current?.row;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-neutral-900">Límite de compra</h3>
        <p className="text-sm text-neutral-500">
          Opcional y por temporada. Al superarlo se avisa, no se bloquea.
        </p>
      </div>

      <div className="space-y-4">
        {message && <Alert variant={message.error ? 'error' : 'success'}>{message.text}</Alert>}

        {seasons && seasons.length > 0 && (
          <div className="md:w-1/2">
            <Select
              label="Temporada"
              options={seasons.map((season) => ({ id: season.id, label: season.name }))}
              value={seasonId}
              onChange={(value) => {
                if (value === null) return;
                setSeasonId(Number(value));
                setMessage(null);
              }}
              data-test-id="limit-season"
            />
          </div>
        )}

        {seasons?.length === 0 ? (
          !message && <p className="text-sm text-neutral-500">Primero crea una temporada.</p>
        ) : !current || !row ? (
          !message?.error && <p className="text-sm text-neutral-500">Cargando…</p>
        ) : (
          <>
            <div className="rounded-lg border border-gray-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-700">
              <p>
                Entregado en la temporada: <strong>{formatQuantity(row.usedKg, 'kg')}</strong> ·{' '}
                <strong>{formatQuantity(row.usedAmount, 'clp')}</strong> sin IVA
              </p>
              {row.level && row.percent !== null && row.limit ? (
                <p className="mt-2 flex items-center gap-2 font-semibold">
                  <TrafficLight level={row.level} percent={row.percent} />
                  {formatPercent(row.percent)} de {formatQuantity(row.limit.amount, row.limit.unit)}
                </p>
              ) : (
                <p className="mt-2 text-neutral-500">Sin límite definido.</p>
              )}
            </div>

            {isAdmin && (
              <LimitForm
                key={`${seasonId}-${row.limit?.unit}-${row.limit?.amount}`}
                limit={row.limit}
                defaultUnit={current.settings.defaultUnit}
                onSave={(unit, amount) =>
                  apply(savePurchaseLimit(seasonId, producerId, { unit, amount }), 'Límite guardado')
                }
                onRemove={() => apply(removePurchaseLimit(seasonId, producerId), 'Límite quitado')}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

function LimitForm({
  limit,
  defaultUnit,
  onSave,
  onRemove,
}: {
  limit: ProducerLimit['row']['limit'];
  defaultUnit: LimitUnit;
  onSave: (unit: LimitUnit, amount: number) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const [unit, setUnit] = useState<LimitUnit>(limit?.unit ?? defaultUnit);
  const [digits, setDigits] = useState(limit ? String(Math.round(limit.amount)) : '');
  const [busy, setBusy] = useState(false);

  const amount = Number(digits);
  const changed =
    amount > 0 && (!limit || unit !== limit.unit || amount !== Math.round(limit.amount));

  const run = async (change: () => Promise<void>) => {
    setBusy(true);
    await change();
    setBusy(false);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (changed && !busy) void run(() => onSave(unit, amount));
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Select
          label="Unidad"
          options={UNIT_OPTIONS}
          value={unit}
          onChange={(value) => value !== null && setUnit(value as LimitUnit)}
          data-test-id="limit-unit"
        />
        <TextField
          label={unit === 'kg' ? 'Límite (kg)' : 'Límite ($)'}
          value={digits ? amount.toLocaleString('es-CL') : ''}
          onChange={(event) => setDigits(event.target.value.replace(/\D/g, '').slice(0, 12))}
          inputMode="numeric"
          disabled={busy}
          data-test-id="limit-amount"
        />
      </div>

      <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
        {limit && (
          <Button type="button" variant="outlined" disabled={busy} onClick={() => void run(onRemove)}>
            Quitar límite
          </Button>
        )}
        <Button type="submit" variant="primary" loading={busy} disabled={!changed}>
          Guardar límite
        </Button>
      </div>
    </form>
  );
}
