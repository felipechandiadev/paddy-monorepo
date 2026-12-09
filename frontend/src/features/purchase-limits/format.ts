import type { LimitKind, Meter, Meters } from './types';

const numberFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

export const KIND_LABEL: Record<LimitKind, string> = { kg: 'Kilos', clp: 'Pesos' };

export const formatQuantity = (value: number, kind: LimitKind) =>
  kind === 'kg' ? `${numberFormatter.format(value)} kg` : `$${numberFormatter.format(value)}`;

export const formatPercent = (percent: number) =>
  // Sobre 100 nunca se redondea hacia 100, para no esconder el exceso
  `${percent > 100 ? Math.ceil(percent) : Math.floor(percent)}%`;

/** "Kg: 72% · $: 104%" */
export const describeMeters = ({ kg, clp }: Meters) =>
  `Kg: ${kg ? formatPercent(kg.percent) : 'sin límite'} · $: ${clp ? formatPercent(clp.percent) : 'sin límite'}`;

/** El más avanzado de los dos límites. */
export const worstMeter = ({ kg, clp }: Meters): (Meter & { kind: LimitKind }) | null => {
  const defined = [
    kg && { ...kg, kind: 'kg' as const },
    clp && { ...clp, kind: 'clp' as const },
  ].filter((meter) => meter !== null);
  return defined.sort((a, b) => b.percent - a.percent)[0] ?? null;
};

/** "quedan 4.800 kg" o "excede $1.800.000" */
export const remainingText = (meter: Meter, kind: LimitKind) =>
  meter.value > meter.limit
    ? `excede ${formatQuantity(meter.value - meter.limit, kind)}`
    : `quedan ${formatQuantity(meter.limit - meter.value, kind)}`;
