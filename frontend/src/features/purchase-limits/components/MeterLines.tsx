import { formatPercent, formatQuantity, KIND_LABEL, remainingText } from '../format';
import type { LimitKind, Meters } from '../types';
import { LEVEL_COLOR } from './TrafficLight';

/** Una línea por límite definido: porcentaje, avance y cuánto queda o excede. */
export default function MeterLines({ kg, clp }: Meters) {
  const meters = (['kg', 'clp'] as LimitKind[]).flatMap((kind) => {
    const meter = kind === 'kg' ? kg : clp;
    return meter ? [{ kind, meter }] : [];
  });
  if (meters.length === 0) return <p className="text-neutral-500">Sin límite definido.</p>;

  return (
    <ul className="space-y-1">
      {meters.map(({ kind, meter }) => (
        <li key={kind} className="flex flex-wrap items-center gap-x-2">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: LEVEL_COLOR[meter.level] }}
            aria-hidden
          />
          <span className="font-semibold">
            {KIND_LABEL[kind]}: {formatPercent(meter.percent)}
          </span>
          <span className="text-neutral-600">
            {formatQuantity(meter.value, kind)} de {formatQuantity(meter.limit, kind)} ·{' '}
            {remainingText(meter, kind)}
          </span>
        </li>
      ))}
    </ul>
  );
}
