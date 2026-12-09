import { Button } from '@/shared/components/ui/Button/Button';
import { formatPercent, formatQuantity, KIND_LABEL } from '../format';
import type { LimitEvaluation, LimitKind } from '../types';

interface Props {
  evaluation: LimitEvaluation;
  producerName: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/** Confirmación antes de guardar sobre algún límite. Avisa, no bloquea. */
export default function ExceededLimitDialog({ evaluation, producerName, onCancel, onConfirm }: Props) {
  const exceeded = (['kg', 'clp'] as LimitKind[]).flatMap((kind) => {
    const meter = evaluation[kind];
    return meter?.level === 'exceeded' ? [{ kind, meter }] : [];
  });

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
          Con esta recepción <strong>{producerName || 'el productor'}</strong> queda así:
        </p>
        <ul className="mt-2 space-y-1 text-sm">
          {exceeded.map(({ kind, meter }) => (
            <li key={kind}>
              <strong>{KIND_LABEL[kind]}:</strong> {formatQuantity(meter.value, kind)}, el{' '}
              {formatPercent(meter.percent)} de {formatQuantity(meter.limit, kind)}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex justify-end gap-2">
          <Button type="button" variant="outlined" autoFocus onClick={onCancel}>
            Volver
          </Button>
          <Button type="button" variant="danger" onClick={onConfirm}>
            Guardar de todas formas
          </Button>
        </div>
      </div>
    </div>
  );
}
