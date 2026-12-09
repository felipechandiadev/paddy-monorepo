'use client';

import { useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import Alert from '@/shared/components/ui/Alert/Alert';
import {
  fetchProducerLimit,
  removePurchaseLimit,
  savePurchaseLimit,
} from '../actions/limits.action';
import { notifyLimitsChanged, subscribeToLimits } from '../events';
import { formatPercent, formatQuantity, KIND_LABEL, remainingText } from '../format';
import type { LimitKind, LimitRow, Meter } from '../types';
import { LimitForm } from './ProducerLimitSection';
import { LEVEL_LABEL } from './RingMeter';
import { LEVEL_COLOR } from './TrafficLight';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

export interface LimitDetailQuery {
  seasonId: number;
  seasonLabel: string;
  producerId: number;
  name: string;
  rut: string;
}

function MeterBlock({ kind, meter }: { kind: LimitKind; meter: Meter | null }) {
  const color = meter ? LEVEL_COLOR[meter.level] : '#d1d5db';
  return (
    <section className="rounded-xl border border-gray-200 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium text-gray-600">{KIND_LABEL[kind]}{kind === 'clp' && ' (sin IVA)'}</h3>
        {meter && (
          <span className="text-xs font-medium" style={{ color }}>
            {LEVEL_LABEL[meter.level]}
          </span>
        )}
      </div>
      {meter ? (
        <>
          <p className="mt-1 text-2xl font-bold tabular-nums" style={{ color }}>
            {formatPercent(meter.percent)}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100">
            <div className="h-full rounded-full" style={{ width: `${Math.min(meter.percent, 100)}%`, backgroundColor: color }} />
          </div>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Comprado</dt>
              <dd className="tabular-nums">{formatQuantity(meter.value, kind)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Límite</dt>
              <dd className="tabular-nums">{formatQuantity(meter.limit, kind)}</dd>
            </div>
            <div className="flex justify-between font-medium">
              <dt className="text-gray-500">{meter.value > meter.limit ? 'Exceso' : 'Disponible'}</dt>
              <dd className="tabular-nums">{remainingText(meter, kind).replace(/^(quedan|excede) /, '')}</dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mt-2 text-sm text-gray-400">Sin límite</p>
      )}
    </section>
  );
}

/** Columna de detalle: el límite de un productor en la temporada, con edición para el administrador. */
export default function LimitDetailPanel({
  seasonId,
  seasonLabel,
  producerId,
  name,
  rut,
  onClose,
}: LimitDetailQuery & { onClose: () => void }) {
  const { isAdmin } = usePermissions();
  const [row, setRow] = useState<LimitRow | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => subscribeToLimits(() => setVersion((n) => n + 1)), []);

  useEffect(() => {
    let cancelled = false;
    void fetchProducerLimit(seasonId, producerId).then((response) => {
      if (cancelled) return;
      if (response.success) setRow(response.data.row);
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
    if (response.success) notifyLimitsChanged(); // refresca este detalle y la lista
  };

  return (
    <section aria-label={`Límite de ${name}`} className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white">
      <header className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
        <div>
          <h2 className="text-lg font-semibold leading-tight">{name}</h2>
          <p className="text-sm text-gray-500">
            {formatChileanRut(rut)} · {seasonLabel}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar detalle" className="font-semibold">
          <span className="text-sm text-sky-700 md:hidden">← Volver</span>
          <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-auto p-4">
        {message && <Alert variant={message.error ? 'error' : 'success'}>{message.text}</Alert>}
        {!row ? (
          !message?.error && <p className="text-center text-sm text-gray-500">Cargando…</p>
        ) : (
          <>
            <MeterBlock kind="kg" meter={row.kg} />
            <MeterBlock kind="clp" meter={row.clp} />
            <p className="text-xs text-gray-500">
              Comprado = recepciones analizadas o liquidadas de la temporada. Histórico total: {formatQuantity(row.historicKg, 'kg')}.
            </p>
            {isAdmin && (
              <div className="border-t border-gray-200 pt-4">
                <h3 className="mb-3 text-sm font-semibold">Editar límites</h3>
                <LimitForm
                  key={`${row.kg?.limit}-${row.clp?.limit}`}
                  current={row}
                  onSave={(amounts) => apply(savePurchaseLimit(seasonId, producerId, amounts), 'Límites guardados')}
                  onRemove={() => apply(removePurchaseLimit(seasonId, producerId), 'Límites quitados')}
                />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
