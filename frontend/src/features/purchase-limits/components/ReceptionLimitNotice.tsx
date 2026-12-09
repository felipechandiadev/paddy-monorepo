'use client';

import { useEffect, useState } from 'react';
import { evaluatePurchaseLimit } from '../actions/limits.action';
import { formatPercent, formatQuantity } from '../format';
import type { EvaluateInput, LimitEvaluation } from '../types';
import TrafficLight from './TrafficLight';

interface Props extends EvaluateInput {
  evaluate?: typeof evaluatePurchaseLimit;
}

/** Aviso en la recepción: cómo queda el límite del productor con esta carga. */
export default function ReceptionLimitNotice({
  producerId,
  kg,
  price,
  excludeReceptionId,
  evaluate = evaluatePurchaseLimit,
}: Props) {
  const [result, setResult] = useState<{ producerId: number; data: LimitEvaluation } | null>(null);

  useEffect(() => {
    if (!producerId) return;
    let cancelled = false;
    // Espera a que se termine de digitar el peso
    const timer = setTimeout(async () => {
      const response = await evaluate({ producerId, kg, price, excludeReceptionId });
      if (!cancelled && response.success) {
        setResult({ producerId, data: response.data });
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [producerId, kg, price, excludeReceptionId, evaluate]);

  if (!result || result.producerId !== producerId) return null;
  const { limit, after } = result.data;
  if (!limit || !after) return null;

  const exceeded = after.level === 'exceeded';
  return (
    <div
      role="status"
      className={`mt-4 rounded-lg border p-3 text-sm ${
        exceeded ? 'border-red-300 bg-red-50 text-red-800' : 'border-gray-200 bg-gray-50'
      }`}
    >
      <p className="flex items-center gap-2 font-semibold">
        <TrafficLight level={after.level} percent={after.percent} />
        Límite de compra: {formatPercent(after.percent)}
      </p>
      <p className="mt-1">
        {formatQuantity(after.value, limit.unit)} de {formatQuantity(limit.amount, limit.unit)}
        {' '}con esta recepción.
      </p>
      {exceeded && (
        <p className="mt-1 font-semibold">
          Se excede en {formatQuantity(after.value - limit.amount, limit.unit)}.
        </p>
      )}
    </div>
  );
}
