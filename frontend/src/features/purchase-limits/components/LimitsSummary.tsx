import { formatPercent, formatQuantity, worstMeter } from '../format';
import type { LimitLevel, LimitRow, LimitSettings, Meter, SeasonTotal } from '../types';
import { LEVEL_LABEL } from './RingMeter';
import { LEVEL_COLOR } from './TrafficLight';

interface Props {
  total: SeasonTotal | null;
  rows: LimitRow[];
  settings: LimitSettings;
  isAdmin: boolean;
  onEditTotal: () => void;
  onEditRules: () => void;
}

const card = 'rounded-xl border border-gray-200 bg-white p-5';
const caption = 'text-sm font-medium text-gray-600';

function Bar({ percent, color }: { percent: number; color: string }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.min(percent, 100)}%`, backgroundColor: color }}
      />
    </div>
  );
}

function TotalLine({ meter, kind }: { meter: Meter; kind: 'kg' | 'clp' }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-20 shrink-0 tabular-nums text-gray-600">
        {kind === 'kg' ? 'Kilos' : 'Pesos'}
      </span>
      <Bar percent={meter.percent} color={LEVEL_COLOR[meter.level]} />
      <span className="w-12 shrink-0 text-right font-semibold tabular-nums">
        {formatPercent(meter.percent)}
      </span>
    </div>
  );
}

export default function LimitsSummary({
  total,
  rows,
  settings,
  isAdmin,
  onEditTotal,
  onEditRules,
}: Props) {
  const limited = rows.filter((row) => row.kg || row.clp);
  const assignedKg =
    total?.assignedKg ?? limited.reduce((sum, row) => sum + (row.kg?.limit ?? 0), 0);
  const assignedClp =
    total?.assignedClp ?? limited.reduce((sum, row) => sum + (row.clp?.limit ?? 0), 0);
  const hasTotal = Boolean(total?.kg || total?.clp);
  const coverage = rows.length ? (limited.length / rows.length) * 100 : 0;

  const counts: Record<LimitLevel, number> = {
    ok: 0,
    warning: 0,
    danger: 0,
    exceeded: 0,
  };
  for (const row of limited) {
    const worst = worstMeter(row);
    if (worst) counts[worst.level] += 1;
  }
  const legend: [LimitLevel, string][] = [
    ['ok', `< ${settings.warningPct}%`],
    ['warning', `${settings.warningPct}% – ${settings.dangerPct}%`],
    ['danger', `${settings.dangerPct}% – 100%`],
    ['exceeded', '> 100%'],
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={card} aria-label="Límite total de la temporada">
          <div className="flex items-start justify-between gap-2">
            <h2 className={caption}>Límite total de la temporada</h2>
            {isAdmin && (
              <button
                type="button"
                onClick={onEditTotal}
                className="cursor-pointer text-sm font-medium text-primary hover:underline"
              >
                {hasTotal ? 'Editar' : 'Definir'}
              </button>
            )}
          </div>
          {hasTotal && total ? (
            <div className="mt-3 space-y-3">
              <p className="text-2xl font-bold tabular-nums">
                {total.kg ? formatQuantity(total.kg.limit, 'kg') : 'Sin tope en kilos'}
                {total.clp && (
                  <span className="ml-2 text-base font-medium text-gray-500">
                    {formatQuantity(total.clp.limit, 'clp')}
                  </span>
                )}
              </p>
              {total.kg && <TotalLine meter={total.kg} kind="kg" />}
              {total.clp && <TotalLine meter={total.clp} kind="clp" />}
            </div>
          ) : (
            <div className="mt-3">
              <p className="text-2xl font-bold text-gray-400">Sin límite definido</p>
              <p className="mt-1 text-xs text-gray-500">
                Tope de toda la compra, aparte de los límites por productor.
              </p>
            </div>
          )}
        </section>

        <section className={card} aria-label="Asignado a productores">
          <h2 className={caption}>Asignado a productores</h2>
          <p className="mt-3 text-2xl font-bold tabular-nums">
            {formatQuantity(assignedKg, 'kg')}
            <span className="ml-2 text-base font-medium text-gray-500">
              {formatQuantity(assignedClp, 'clp')}
            </span>
          </p>
          <div className="mt-3 flex items-center gap-3">
            <Bar percent={coverage} color="#6366f1" />
            <span className="w-12 shrink-0 text-right text-sm font-semibold tabular-nums">
              {Math.round(coverage)}%
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {limited.length} de {rows.length} productores con límite
          </p>
        </section>

        <section className={card} aria-label="Semáforo">
          <div className="flex items-start justify-between gap-2">
            <h2 className={caption}>Semáforo de alertas</h2>
            {isAdmin && (
              <button
                type="button"
                onClick={onEditRules}
                className="cursor-pointer text-sm font-medium text-primary hover:underline"
              >
                Editar reglas
              </button>
            )}
          </div>
          <div
            className="mt-3 flex h-2 overflow-hidden rounded-full bg-gray-100"
            role="img"
            aria-label="Distribución de productores por nivel"
          >
            {legend.map(([level]) =>
              counts[level] > 0 ? (
                <div
                  key={level}
                  style={{
                    width: `${(counts[level] / Math.max(limited.length, 1)) * 100}%`,
                    backgroundColor: LEVEL_COLOR[level],
                  }}
                />
              ) : null,
            )}
          </div>
          <p className="mt-2 text-xs text-gray-500">
            {limited.length} productores con límite, repartidos por nivel. Cada uno cuenta en el
            nivel de su límite más avanzado (kilos o pesos). Se avisa, no se bloquea.
          </p>
        </section>
      </div>

      <ul
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
        aria-label="Productores por nivel del semáforo"
      >
        {legend.map(([level, range]) => (
          <li
            key={level}
            className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3"
          >
            <span
              className="h-9 w-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: LEVEL_COLOR[level] }}
              aria-hidden
            />
            <span className="min-w-0 leading-tight">
              <span className="block text-xs text-gray-500">
                {LEVEL_LABEL[level]} · {range}
              </span>
              <span className="block text-xl font-bold tabular-nums">
                {counts[level]}{' '}
                <span className="text-xs font-normal text-gray-500">
                  {counts[level] === 1 ? 'productor' : 'productores'}
                </span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
