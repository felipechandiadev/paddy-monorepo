import { formatPercent, formatQuantity } from '../format';
import type { LimitEvaluation } from '../types';

interface Props {
  evaluation: LimitEvaluation;
  producerName: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmación antes de guardar sobre el límite. Avisa, no bloquea. */
export default function ExceededLimitDialog({ evaluation, producerName, onCancel, onConfirm }: Props) {
  const { limit, after } = evaluation;
  if (!limit || !after) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="limite-superado"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <h3 id="limite-superado" className="text-lg font-bold text-red-700">
          Se supera el límite de compra
        </h3>
        <p className="mt-3 text-sm text-gray-700">
          Con esta recepción <strong>{producerName || 'el productor'}</strong> llega a{' '}
          <strong>{formatQuantity(after.value, limit.unit)}</strong>, el{' '}
          {formatPercent(after.percent)} de su límite de {formatQuantity(limit.amount, limit.unit)}.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            autoFocus
            onClick={onCancel}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold hover:bg-gray-100"
          >
            Volver
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            Guardar de todas formas
          </button>
        </div>
      </div>
    </div>
  );
}
