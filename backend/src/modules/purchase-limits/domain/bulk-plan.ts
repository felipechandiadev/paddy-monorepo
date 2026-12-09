export interface Tier {
  /** El tramo aplica a bases menores que este valor. null = sin tope (último tramo). */
  upToKg: number | null;
  factorPct: number;
}

export interface BulkRule {
  baseType: 'seasons' | 'fixed';
  baseSeasonIds: number[];
  fixedKg: number | null;
  /** 'tiers' = factor según tramos; 'adjust' = mismo porcentaje para todos. */
  mode?: 'tiers' | 'adjust';
  /** Variación sobre la base en modo 'adjust': -10 deja el 90 %, 5 deja el 105 %. */
  adjustPct?: number;
  tiers: Tier[];
  minKg: number | null;
  maxKg: number | null;
  roundKg: number;
  /** Pesos por kilo sin IVA para derivar el límite en pesos. null = sin límite en pesos. */
  referencePrice: number | null;
  noHistory: 'skip' | 'default';
  defaultKg: number | null;
  replaceExisting: boolean;
}

export type BulkFlag = 'noHistory' | 'min' | 'max' | 'drop';

/** Un límite que baja más de esto respecto a lo entregado se marca para revisión. */
export const DROP_ALERT_RATIO = 0.7;

/** Factor del primer tramo cuyo tope supera la base. El último tramo no tiene tope. */
export function factorFor(baseKg: number, tiers: Tier[]): number {
  const ordered = [...tiers].sort(
    (a, b) => (a.upToKg ?? Number.POSITIVE_INFINITY) - (b.upToKg ?? Number.POSITIVE_INFINITY),
  );
  const tier = ordered.find((item) => item.upToKg === null || baseKg < item.upToKg);
  return (tier ?? ordered[ordered.length - 1]).factorPct;
}

export const roundTo = (value: number, step: number) =>
  Math.max(step, Math.round(value / step) * step);

/** Promedio de los kilos de las temporadas en que el productor entregó. 0 si nunca entregó. */
export function averageBase(kgBySeason: number[]): number {
  const delivered = kgBySeason.filter((kg) => kg > 0);
  if (delivered.length === 0) return 0;
  return delivered.reduce((sum, kg) => sum + kg, 0) / delivered.length;
}

export interface Computed {
  kgAmount: number | null;
  factorPct: number | null;
  flags: BulkFlag[];
}

/** Límite en kilos de un productor según la regla. null si no corresponde asignarle. */
export function computeKg(baseKg: number, rule: BulkRule): Computed {
  const flags: BulkFlag[] = [];

  if (rule.baseType === 'fixed') {
    return { kgAmount: rule.fixedKg, factorPct: null, flags };
  }

  if (baseKg <= 0) {
    flags.push('noHistory');
    if (rule.noHistory === 'skip' || rule.defaultKg === null) {
      return { kgAmount: null, factorPct: null, flags };
    }
    return { kgAmount: rule.defaultKg, factorPct: null, flags };
  }

  const factorPct =
    rule.mode === 'adjust' ? 100 + (rule.adjustPct ?? 0) : factorFor(baseKg, rule.tiers);
  let value = (baseKg * factorPct) / 100;
  if (rule.minKg !== null && value < rule.minKg) {
    value = rule.minKg;
    flags.push('min');
  }
  if (rule.maxKg !== null && value > rule.maxKg) {
    value = rule.maxKg;
    flags.push('max');
  }
  const kgAmount = roundTo(value, rule.roundKg);
  if (kgAmount < baseKg * DROP_ALERT_RATIO) flags.push('drop');
  return { kgAmount, factorPct, flags };
}

/** Límite en pesos derivado del de kilos con el precio de referencia. */
export function clpFor(kgAmount: number | null, referencePrice: number | null): number | null {
  if (kgAmount === null || referencePrice === null) return null;
  return Math.round(kgAmount * referencePrice);
}
