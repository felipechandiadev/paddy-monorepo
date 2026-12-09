'use client';

import { useEffect, useState } from 'react';
import { evaluatePurchaseLimit } from '../actions/limits.action';
import { formatPercent, formatQuantity, KIND_LABEL } from '../format';
import type { EvaluateInput, LimitEvaluation, LimitKind, ProjectedMeter } from '../types';
import TrafficLight, { LEVEL_COLOR } from './TrafficLight';

/** Aviso en el resumen de la recepción: cómo quedan los límites al sumar esta carga. */
export default function ReceptionLimitNotice({
  producerId,
  kg,
  price,
  excludeReceptionId,
}: EvaluateInput) {
  const [result, setResult] = useState<{ producerId: number; data: LimitEvaluation | null }>();

  useEffect(() => {
    if (!producerId) return;
    let cancelled = false;
    // Espera a que se termine de digitar el peso
    const timer = setTimeout(async () => {
      const response = await evaluatePurchaseLimit({
        producerId,
        kg,
        price,
        excludeReceptionId,
      }).catch(() => null);
      if (!cancelled) {
        setResult({ producerId, data: response?.success ? response.data : null });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [producerId, kg, price, excludeReceptionId]);

  if (!producerId || !result || result.producerId !== producerId) return null;
  if (!result.data) {
    return (
      <p role="status" className="mb-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
        No se pudo verificar el límite de compra.
      </p>
    );
  }

  const { kg: kgMeter, clp } = result.data;
  if (!kgMeter && !clp) return null;
  const exceeded = [kgMeter, clp].some((meter) => meter?.level === 'exceeded');

  return (
    <div
      role="status"
      className={`mb-3 max-h-[40vh] overflow-y-auto rounded-lg border p-3 text-xs ${
        exceeded ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-gray-50'
      }`}
    >
      <p className="flex items-center gap-2 text-sm font-semibold">
        <TrafficLight kg={kgMeter} clp={clp} />
        {exceeded ? 'Se supera el límite de compra' : 'Límite de compra'}
      </p>
      {kgMeter && <Projection kind="kg" meter={kgMeter} />}
      {clp && <Projection kind="clp" meter={clp} />}
    </div>
  );
}

function Projection({ kind, meter }: { kind: LimitKind; meter: ProjectedMeter }) {
  const line = (label: string, value: number) => (
    <div className="flex justify-between">
      <dt className="text-gray-600">{label}</dt>
      <dd>{formatQuantity(value, kind)}</dd>
    </div>
  );

  return (
    <dl className="mt-2">
      <div className="flex items-center justify-between font-semibold">
        <span className="flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: LEVEL_COLOR[meter.level] }}
            aria-hidden
          />
          {KIND_LABEL[kind]}
        </span>
        <span>{formatPercent(meter.percent)}</span>
      </div>
      {line('Entregado', meter.before)}
      {line('+ Esta recepción', meter.incoming)}
      <div className="border-t border-gray-300" />
      {line('= Quedaría', meter.value)}
      {line('Límite', meter.limit)}
      {meter.level === 'exceeded' && (
        <p className="font-semibold text-red-700">
          Se excede en {formatQuantity(meter.value - meter.limit, kind)}
        </p>
      )}
    </dl>
  );
}
