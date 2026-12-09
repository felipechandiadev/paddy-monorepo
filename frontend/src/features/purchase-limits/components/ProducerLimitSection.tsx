'use client';

import { useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import { fetchSeasons } from '@/features/seasons/actions/fetchSeasons.action';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Select from '@/shared/components/ui/Select/Select';
import {
  fetchProducerLimit,
  removePurchaseLimit,
  savePurchaseLimit,
} from '../actions/limits.action';
import { notifyLimitsChanged } from '../events';
import { formatQuantity } from '../format';
import type { LimitAmounts, Meters, ProducerLimit } from '../types';
import LimitInput from './LimitInput';
import MeterLines from './MeterLines';
import { useLimitDraft } from './useLimitDraft';

interface Season {
  id: number;
  name: string;
  isActive?: boolean;
}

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
    if (response.success) {
      setVersion((value) => value + 1);
      notifyLimitsChanged();
    }
  };

  const current = data?.seasonId === seasonId ? data : null;
  const row = current?.row;

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-neutral-900">Límite de compra</h3>
        <p className="text-sm text-neutral-500">
          Opcionales y por temporada: en kilos, en pesos o ambos. Al superarlos se avisa, no se bloquea.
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
              <div className="mt-2">
                <MeterLines kg={row.kg} clp={row.clp} />
              </div>
            </div>

            {isAdmin && (
              <LimitForm
                key={`${seasonId}-${row.kg?.limit}-${row.clp?.limit}`}
                current={row}
                onSave={(amounts) =>
                  apply(savePurchaseLimit(seasonId, producerId, amounts), 'Límites guardados')
                }
                onRemove={() => apply(removePurchaseLimit(seasonId, producerId), 'Límites quitados')}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function LimitForm({
  current,
  onSave,
  onRemove,
}: {
  current: Meters;
  onSave: (amounts: LimitAmounts) => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const draft = useLimitDraft(current);
  const [busy, setBusy] = useState(false);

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
        if (draft.changed && !busy) void run(() => onSave(draft.amounts));
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <LimitInput
          label="Límite en kilos"
          digits={draft.kgDigits}
          onChange={draft.setKg}
          disabled={busy}
          data-test-id="limit-kg"
        />
        <LimitInput
          label="Límite en pesos"
          digits={draft.clpDigits}
          onChange={draft.setClp}
          disabled={busy}
          data-test-id="limit-clp"
        />
      </div>
      <p className="text-xs text-neutral-500">Deja un campo vacío para no usar ese límite.</p>

      <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
        {(current.kg || current.clp) && (
          <Button type="button" variant="outlined" disabled={busy} onClick={() => void run(onRemove)}>
            Quitar límites
          </Button>
        )}
        <Button type="submit" variant="primary" loading={busy} disabled={!draft.changed}>
          Guardar límites
        </Button>
      </div>
    </form>
  );
}
