import { averageBase, BulkRule, clpFor, computeKg, factorFor, roundTo } from './bulk-plan';

const rule = (overrides: Partial<BulkRule> = {}): BulkRule => ({
  baseType: 'seasons',
  baseSeasonIds: [1],
  fixedKg: null,
  tiers: [
    { upToKg: 50_000, factorPct: 120 },
    { upToKg: 300_000, factorPct: 105 },
    { upToKg: null, factorPct: 95 },
  ],
  minKg: null,
  maxKg: null,
  roundKg: 100,
  referencePrice: null,
  noHistory: 'skip',
  defaultKg: null,
  replaceExisting: false,
  ...overrides,
});

describe('bulk-plan', () => {
  it('elige el tramo por la base, con el tope exclusivo', () => {
    const { tiers } = rule();
    expect(factorFor(49_999, tiers)).toBe(120);
    expect(factorFor(50_000, tiers)).toBe(105);
    expect(factorFor(300_000, tiers)).toBe(95);
    expect(factorFor(1_300_000, tiers)).toBe(95);
  });

  it('acepta los tramos en cualquier orden', () => {
    const tiers = [
      { upToKg: null, factorPct: 95 },
      { upToKg: 50_000, factorPct: 120 },
    ];
    expect(factorFor(10, tiers)).toBe(120);
    expect(factorFor(60_000, tiers)).toBe(95);
  });

  it('aplica factor y redondea', () => {
    expect(computeKg(134_764, rule()).kgAmount).toBe(141_500); // 105% = 141.502,2
    expect(computeKg(100_000, rule()).kgAmount).toBe(105_000);
    expect(roundTo(12, 100)).toBe(100); // nunca queda en 0
  });

  it('respeta mínimo y máximo y lo marca', () => {
    const low = computeKg(5_873, rule({ minKg: 10_000 }));
    expect(low.kgAmount).toBe(10_000);
    expect(low.flags).toContain('min');

    const high = computeKg(1_323_213, rule({ maxKg: 1_000_000 }));
    expect(high.kgAmount).toBe(1_000_000);
    expect(high.flags).toEqual(['max']);

    const cut = computeKg(1_323_213, rule({ maxKg: 500_000 }));
    expect(cut.flags).toEqual(['max', 'drop']); // baja más de 30% respecto a la base
  });

  it('marca sin historial y omite o usa el monto por defecto', () => {
    expect(computeKg(0, rule())).toEqual({ kgAmount: null, factorPct: null, flags: ['noHistory'] });
    const withDefault = computeKg(0, rule({ noHistory: 'default', defaultKg: 20_000 }));
    expect(withDefault.kgAmount).toBe(20_000);
    expect(withDefault.flags).toContain('noHistory');
    expect(computeKg(0, rule({ noHistory: 'default', defaultKg: null })).kgAmount).toBeNull();
  });

  it('monto fijo ignora la base', () => {
    expect(computeKg(0, rule({ baseType: 'fixed', fixedKg: 80_000 })).kgAmount).toBe(80_000);
  });

  it('promedia solo las temporadas en que entregó', () => {
    expect(averageBase([100, 0, 300])).toBe(200);
    expect(averageBase([0, 0])).toBe(0);
  });

  it('deriva pesos del precio de referencia', () => {
    expect(clpFor(141_500, 350)).toBe(49_525_000);
    expect(clpFor(141_500, null)).toBeNull();
    expect(clpFor(null, 350)).toBeNull();
  });

  it('en modo ajuste aplica el mismo porcentaje a todos, sin mirar los tramos', () => {
    const adjust = rule({ mode: 'adjust', adjustPct: -10 });
    expect(computeKg(10_000, adjust).kgAmount).toBe(9_000);
    expect(computeKg(1_000_000, adjust).kgAmount).toBe(900_000);
    expect(computeKg(1_000_000, adjust).factorPct).toBe(90);
    expect(computeKg(10_000, rule({ mode: 'adjust', adjustPct: 5 })).kgAmount).toBe(10_500);
  });
});
