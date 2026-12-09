'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import LimitsCard from '@/features/purchase-limits/components/LimitsCard';
import {
  useOpenAdvancesEvaluation,
  useOpenCompletedSettlements,
  useOpenLimits,
  useOpenPendingReceptions,
  useOpenProducers,
} from '@/features/receptions/components/DashboardSlider';
import { fetchDashboardMetrics } from '../actions/metrics.action';
import type { DashboardMetrics, DashboardScope, MetricsResult, SeasonOption } from '../types';
import { CardDefinition, CARDS, FAMILY_LABEL, type CardFamily } from './cards';
import DashboardCard, { DashboardCardProps } from './DashboardCard';
import styles from './dashboard.module.css';
import { useCardOrder } from './useCardOrder';

const CACHE_MS = 60_000;
// La tarjeta de límites tiene su propia consulta; va después de las pendientes
const DEFAULT_ORDER = CARDS.flatMap((card) => (card.id === 'pending' ? [card.id, 'limits'] : [card.id]));
type Loader = (scope: DashboardScope) => Promise<MetricsResult>;

const scopeListeners = new Set<() => void>();
const subscribeToScopes = (listener: () => void) => {
  scopeListeners.add(listener);
  return () => void scopeListeners.delete(listener);
};

/** Elección guardada mientras dure la sesión del navegador. `undefined` antes de leerla. */
function useStoredScope(key: string) {
  const saved = useSyncExternalStore<string | null | undefined>(
    subscribeToScopes,
    () => sessionStorage.getItem(key),
    () => undefined,
  );
  const save = (value: string) => {
    sessionStorage.setItem(key, value);
    scopeListeners.forEach((listener) => listener());
  };
  return [saved, save] as const;
}

interface Props {
  seasons: SeasonOption[];
  activeSeasonId: number | null;
  /** Se reemplaza en pruebas. */
  loadMetrics?: Loader;
}

export default function DashboardGrid({ seasons, activeSeasonId, loadMetrics = fetchDashboardMetrics }: Props) {
  // Una consulta por alcance, compartida entre tarjetas y reutilizada por un minuto
  const cache = useRef(new Map<DashboardScope, { at: number; result: Promise<MetricsResult> }>());

  const load = useCallback<Loader>(
    (scope) => {
      const hit = cache.current.get(scope);
      if (hit && Date.now() - hit.at < CACHE_MS) return hit.result;

      const result = loadMetrics(scope)
        .catch((): MetricsResult => ({ success: false, error: 'No se pudieron cargar los datos' }))
        .then((value) => {
          if (!value.success) cache.current.delete(scope); // los errores no se guardan
          return value;
        });
      cache.current.set(scope, { at: Date.now(), result });
      return result;
    },
    [loadMetrics],
  );

  const { order, draggingId, handleProps, gridRef, slotRef } = useCardOrder(DEFAULT_ORDER);
  const openLimits = useOpenLimits();
  const dragFor = (id: string) => ({ id, active: draggingId === id, handleProps: handleProps(id) });

  return (
    <>
    <ul className={styles.legend} aria-label="Colores por tema">
      {(Object.keys(FAMILY_LABEL) as CardFamily[]).map((family) => (
        <li key={family} className={`${styles.legendItem} ${styles[family]}`}>
          <span className={styles.dot} aria-hidden />
          {FAMILY_LABEL[family]}
        </li>
      ))}
    </ul>
    <section ref={gridRef} className={styles.grid} aria-label="Indicadores">
      {order.map((id) =>
        id === 'limits' ? (
          <LimitsCard
            key={id}
            drag={dragFor(id)}
            seasons={seasons}
            activeSeasonId={activeSeasonId}
            onOpen={openLimits}
          />
        ) : (
          <MetricCard
            key={id}
            card={CARDS.find((card) => card.id === id)!}
            drag={dragFor(id)}
            seasons={seasons}
            activeSeasonId={activeSeasonId}
            load={load}
          />
        ),
      )}
      <div ref={slotRef} className={styles.slot} aria-hidden />
    </section>
    </>
  );
}

/** "COSECHA 2026" -> "Cosecha 2026" para el selector. */
const optionLabel = (name: string) =>
  name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name;

function MetricCard({
  card,
  seasons,
  activeSeasonId,
  load,
  drag,
}: {
  drag: DashboardCardProps['drag'];
  card: CardDefinition;
  seasons: SeasonOption[];
  activeSeasonId: number | null;
  load: Loader;
}) {
  const [saved, saveScope] = useStoredScope(`paddy.dashboard.scope.${card.id}`);
  const restored = saved !== undefined;

  // null = no hay cosecha activa configurada
  const scope: DashboardScope | null =
    saved === 'historico'
      ? 'historico'
      : (seasons.find((season) => String(season.id) === saved)?.id ??
        (card.defaultScope === 'historico' ? 'historico' : activeSeasonId));

  const [result, setResult] = useState<{ scope: DashboardScope; value: MetricsResult }>();
  const [attempt, setAttempt] = useState(0);
  const openPending = useOpenPendingReceptions();
  const openProducers = useOpenProducers();
  const openAdvances = useOpenAdvancesEvaluation();
  const openSettlements = useOpenCompletedSettlements();

  useEffect(() => {
    if (!restored || scope === null) return;
    let cancelled = false;
    void load(scope).then((value) => {
      if (!cancelled) setResult({ scope, value });
    });
    return () => {
      cancelled = true;
    };
  }, [restored, scope, load, attempt]);

  const current = result && result.scope === scope ? result.value : undefined;
  const data: DashboardMetrics | null =
    current?.success && card.hasData(current.data) ? current.data : null;
  const scopeName =
    scope === 'historico' ? 'Histórico' : (seasons.find((s) => s.id === scope)?.name ?? '');

  const selector = (
    <select
      className={styles.select}
      aria-label={`Alcance de ${card.title}`}
      value={scope ?? ''}
      onChange={(event) => saveScope(event.target.value)}
    >
      {scope === null && (
        <option value="" disabled>
          Elegir
        </option>
      )}
      {seasons.map((season) => (
        <option key={season.id} value={season.id}>
          {optionLabel(season.name)}
        </option>
      ))}
      <option value="historico">Histórico</option>
    </select>
  );

  const action =
    card.id === 'pending' && data && scope !== null
      ? {
          label: `Ver detalle: ${card.value(data)}, ${scopeName}`,
          onClick: () =>
            openPending({
              expectedCount: data.receptions.pending,
              seasonId: scope === 'historico' ? undefined : scope,
              seasonLabel: scopeName,
            }),
        }
      : card.id === 'completed-settlements' && data && scope !== null
        ? {
            label: `Ver detalle: ${card.value(data)} liquidaciones completadas, ${scopeName}`,
            onClick: () =>
              openSettlements({
                expectedCount: data.settlements.completed,
                seasonId: scope === 'historico' ? undefined : scope,
                seasonLabel: scopeName,
              }),
          }
      : card.id === 'active-advances' && data && scope !== null
        ? {
            label: `Evaluar anticipos: ${card.value(data)} vigentes, ${scopeName}`,
            onClick: () => openAdvances({ scope, scopeLabel: scopeName }),
          }
      : card.id === 'producers' && data
        ? {
            label: `Ver detalle: ${card.value(data)} productores`,
            onClick: () =>
              openProducers({
                // La lista usa la cosecha activa; la temporada se cambia en el detalle del productor
                seasonId: activeSeasonId,
                seasonLabel: seasons.find((season) => season.id === activeSeasonId)?.name ?? '',
              }),
          }
        : undefined;

  return (
    <DashboardCard title={card.title} tone={card.tone} family={card.family} selector={selector} action={action} drag={drag}>
      {scope === null ? (
        <p className={styles.notice}>
          No hay cosecha activa.{' '}
          <Link href="/paddy/settings/seasons" className={styles.link}>
            Configurar
          </Link>
        </p>
      ) : !current ? (
        <>
          <span className={styles.skeleton} aria-hidden />
          <span className="sr-only">Cargando {card.title}</span>
        </>
      ) : !current.success ? (
        <p className={styles.notice}>
          {current.error}.{' '}
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setResult(undefined);
              setAttempt((n) => n + 1);
            }}
          >
            Reintentar
          </button>
        </p>
      ) : !data ? (
        <>
          <span className={styles.value}>Sin datos</span>
          <span className={styles.supporting}>{scopeName}</span>
        </>
      ) : (
        <>
          <span className={styles.value}>{card.value(data)}</span>
          <span className={styles.supporting}>{card.supporting(data, scopeName)}</span>
        </>
      )}
    </DashboardCard>
  );
}
