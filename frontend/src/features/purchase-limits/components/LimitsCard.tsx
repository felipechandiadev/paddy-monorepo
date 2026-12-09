'use client';

import Link from 'next/link';
import { useEffect, useState, useSyncExternalStore } from 'react';
import DashboardCard, { DashboardCardProps } from '@/features/dashboard/components/DashboardCard';
import styles from '@/features/dashboard/components/dashboard.module.css';
import type { SeasonOption } from '@/features/dashboard/types';
import { fetchLimitStatus } from '../actions/limits.action';
import { subscribeToLimits } from '../events';
import { describeMeters, worstMeter } from '../format';
import type { ActionResult, LimitStatus } from '../types';
import type { LimitsQuery } from './LimitsPanel';
import { LEVEL_COLOR } from './TrafficLight';

const KEY = 'paddy.dashboard.scope.limits';
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

interface Props {
  seasons: SeasonOption[];
  activeSeasonId: number | null;
  drag: DashboardCardProps['drag'];
  onOpen: (query: LimitsQuery) => void;
}

/** Cuántos productores superaron o están por superar alguno de sus límites. */
export default function LimitsCard({ seasons, activeSeasonId, drag, onOpen }: Props) {
  const saved = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => sessionStorage.getItem(KEY),
    () => undefined,
  );
  const restored = saved !== undefined;
  const seasonId = seasons.find((season) => String(season.id) === saved)?.id ?? activeSeasonId;
  const seasonName = seasons.find((season) => season.id === seasonId)?.name ?? '';

  const [result, setResult] = useState<{ seasonId: number; value: ActionResult<LimitStatus> }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => subscribeToLimits(() => setAttempt((n) => n + 1)), []);

  useEffect(() => {
    if (!restored || seasonId === null) return;
    let cancelled = false;
    void fetchLimitStatus(seasonId).then((value) => {
      if (!cancelled) setResult({ seasonId, value });
    });
    return () => {
      cancelled = true;
    };
  }, [restored, seasonId, attempt]);

  const current = result && result.seasonId === seasonId ? result.value : undefined;
  const data = current?.success ? current.data : null;
  const worst = data?.rows.map((row) => worstMeter(row)?.level) ?? [];
  const exceeded = worst.filter((level) => level === 'exceeded').length;
  const near = worst.filter((level) => level === 'danger').length;

  const count = (value: number, label: string, color: string) => (
    <span className="flex items-center gap-2">
      <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      <strong className="text-2xl leading-none">{value}</strong>
      <span className="text-xs text-gray-600">{label}</span>
    </span>
  );

  return (
    <DashboardCard
      title="Límites de compra"
      tone="operation"
      family="people"
      drag={drag}
      action={
        data && data.rows.length > 0 && seasonId !== null
          ? {
              label: `Ver detalle: ${exceeded} superados, ${near} por superar, ${seasonName}`,
              onClick: () => onOpen({ seasonId, seasonLabel: seasonName }),
            }
          : undefined
      }
      selector={
        <select
          className={styles.select}
          aria-label="Temporada de Límites de compra"
          value={seasonId ?? ''}
          onChange={(event) => {
            sessionStorage.setItem(KEY, event.target.value);
            listeners.forEach((listener) => listener());
          }}
        >
          {seasonId === null && (
            <option value="" disabled>
              Elegir
            </option>
          )}
          {seasons.map((season) => (
            <option key={season.id} value={season.id}>
              {season.name}
            </option>
          ))}
        </select>
      }
    >
      {seasonId === null ? (
        <p className={styles.notice}>
          No hay cosecha activa.{' '}
          <Link href="/paddy/settings/seasons" className={styles.link}>
            Configurar
          </Link>
        </p>
      ) : !current ? (
        <>
          <span className={styles.skeleton} aria-hidden />
          <span className="sr-only">Cargando Límites de compra</span>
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
      ) : current.data.rows.length === 0 && !current.data.total?.kg && !current.data.total?.clp ? (
        <>
          <span className={styles.value}>Sin límites</span>
          <span className={styles.supporting}>{seasonName}</span>
        </>
      ) : (
        <>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-4">
            {count(exceeded, 'superados', LEVEL_COLOR.exceeded)}
            {count(near, `sobre ${current.data.settings.dangerPct}%`, LEVEL_COLOR.danger)}
          </span>
          <span className={styles.supporting}>
            {current.data.rows.length === 1
              ? 'de 1 productor con límite'
              : `de ${current.data.rows.length} productores con límite`}
          </span>
          {current.data.total && (current.data.total.kg || current.data.total.clp) && (
            <span className={`${styles.supporting} flex flex-wrap items-center gap-x-2`}>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: LEVEL_COLOR[(worstMeter(current.data.total) ?? { level: 'ok' as const }).level] }}
                aria-hidden
              />
              Total temporada: {describeMeters(current.data.total)}
            </span>
          )}
        </>
      )}
    </DashboardCard>
  );
}
