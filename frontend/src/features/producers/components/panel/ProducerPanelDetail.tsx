'use client';

import { useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import { fetchSeasons } from '@/features/seasons/actions/fetchSeasons.action';
import {
  fetchProducerLimit,
  removePurchaseLimit,
  savePurchaseLimit,
} from '@/features/purchase-limits/actions/limits.action';
import { notifyLimitsChanged, subscribeToLimits } from '@/features/purchase-limits/events';
import { LimitForm } from '@/features/purchase-limits/components/ProducerLimitSection';
import { LEVEL_LABEL } from '@/features/purchase-limits/components/RingMeter';
import { LEVEL_COLOR } from '@/features/purchase-limits/components/TrafficLight';
import {
  formatPercent,
  formatQuantity,
  remainingText,
  worstMeter,
} from '@/features/purchase-limits/format';
import type { LimitRow, LimitKind, Meter } from '@/features/purchase-limits/types';
import { fetchSettlements } from '@/features/finances/actions/finances.action';
import type { Settlement } from '@/features/finances/types/finances.types';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Select from '@/shared/components/ui/Select/Select';
import {
  fetchProducerPendingBalance,
  fetchProducerReceptions,
} from '../../actions/producers.action';
import type {
  Producer,
  ProducerPendingBalanceAdvance,
  ProducerPendingBalanceReception,
  ProducerReceptionItem,
} from '../../types/producers.types';
import ProducerDetailDialog from '../detail/ProducerDetailDialog';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

interface SeasonChoice {
  id: number;
  name: string;
  isActive?: boolean;
}

type Tab = 'summary' | 'receptions' | 'data';
const TABS: [Tab, string][] = [
  ['summary', 'Resumen'],
  ['receptions', 'Recepciones'],
  ['data', 'Datos'],
];
const STATUS_LABEL = { analyzed: 'Analizada', settled: 'Liquidada', cancelled: 'Anulada' } as const;
const STATUS_COLOR = { analyzed: 'text-amber-700', settled: 'text-emerald-700', cancelled: 'text-gray-500' } as const;
const day = (iso: string) => (iso ? new Date(iso).toLocaleDateString('es-CL') : '—');

const settlementAmount = (settlement: Settlement) =>
  Number(settlement.amountDue) || Number(settlement.liquidationTotal) || 0;
const DAY_MS = 86_400_000;

interface Notice {
  tone: 'danger' | 'warning' | 'info';
  text: string;
}

/** Avisos que importan: límites, antigüedad de lo pendiente, anticipos con interés, saldo y borradores. */
function buildNotices(input: {
  active: boolean;
  worst: ReturnType<typeof worstMeter>;
  limit: LimitRow | null;
  pending: ProducerPendingBalanceReception[];
  advances: ProducerPendingBalanceAdvance[];
  advanceInterest: number;
  balance: number;
  drafts: number;
  deliveredKg: number;
  loaded: boolean;
}): Notice[] {
  if (!input.loaded) return [];
  const list: Notice[] = [];
  const { worst, limit } = input;
  if (worst && limit && (worst.level === 'exceeded' || worst.level === 'danger')) {
    list.push({
      tone: worst.level === 'exceeded' ? 'danger' : 'warning',
      text:
        worst.level === 'exceeded'
          ? `Superó su límite de compra: ${remainingText(worst, worst.kind)}.`
          : `Está cerca de su límite de compra (${formatPercent(worst.percent)}): ${remainingText(worst, worst.kind)}.`,
    });
  }
  const oldest = input.pending.map((reception) => Date.parse(reception.createdAt)).filter(Number.isFinite).sort()[0];
  if (oldest) {
    const days = Math.floor((Date.now() - oldest) / DAY_MS);
    if (days >= 30) {
      list.push({ tone: 'warning', text: `Tiene recepciones sin liquidar hace ${days} días.` });
    }
  }
  if (input.advanceInterest > 0) {
    list.push({
      tone: 'info',
      text: `${input.advances.length} ${input.advances.length === 1 ? 'anticipo acumula' : 'anticipos acumulan'} ${formatQuantity(input.advanceInterest, 'clp')} de interés.`,
    });
  }
  if (input.balance < 0) {
    list.push({
      tone: 'danger',
      text: `Los anticipos superan lo que se le debe por recepciones en ${formatQuantity(-input.balance, 'clp')}.`,
    });
  }
  if (input.drafts > 0) {
    list.push({
      tone: 'info',
      text: `${input.drafts} ${input.drafts === 1 ? 'pre-liquidación' : 'pre-liquidaciones'} sin completar.`,
    });
  }
  if (input.active && input.deliveredKg === 0 && input.pending.length === 0) {
    list.push({ tone: 'info', text: 'Sin entregas en esta temporada.' });
  }
  if (!input.active && (input.pending.length > 0 || input.advances.length > 0)) {
    list.push({ tone: 'warning', text: 'Está inactivo pero tiene saldo por liquidar o anticipos vigentes.' });
  }
  return list;
}

const NOTICE_STYLE = {
  danger: 'bg-red-50 text-red-800 border-red-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  info: 'bg-sky-50 text-sky-900 border-sky-200',
} as const;

function Bar({ kind, meter }: { kind: LimitKind; meter: Meter | null }) {
  const color = meter ? LEVEL_COLOR[meter.level] : '#d1d5db';
  return (
    <div>
      <p className="text-xs text-gray-500">
        {kind === 'kg' ? 'Kilos' : 'Pesos (sin IVA)'} · {meter ? formatPercent(meter.percent) : 'sin límite'}
      </p>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.min(meter?.percent ?? 0, 100)}%`, backgroundColor: color }}
        />
      </div>
      {meter && (
        <p className="mt-1.5 text-xs text-gray-700">
          {formatQuantity(meter.value, kind)} de {formatQuantity(meter.limit, kind)} · {remainingText(meter, kind)}
        </p>
      )}
    </div>
  );
}

/** Columna de detalle: resumen del productor en la temporada elegida (por defecto la activa). */
export default function ProducerPanelDetail({
  producer,
  defaultSeasonId,
  onClose,
}: {
  producer: Producer;
  defaultSeasonId: number | null;
  onClose: () => void;
}) {
  const { isAdmin } = usePermissions();
  const producerId = Number(producer.id);
  const [seasons, setSeasons] = useState<SeasonChoice[]>([]);
  const [seasonId, setSeasonId] = useState<number | null>(defaultSeasonId);
  const [tab, setTab] = useState<Tab>('summary');
  const [limit, setLimit] = useState<LimitRow | null>(null);
  const [pending, setPending] = useState<ProducerPendingBalanceReception[] | null>(null);
  const [advances, setAdvances] = useState<ProducerPendingBalanceAdvance[]>([]);
  const [settlements, setSettlements] = useState<Settlement[] | null>(null);
  const [receptions, setReceptions] = useState<ProducerReceptionItem[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [showFicha, setShowFicha] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => subscribeToLimits(() => setVersion((n) => n + 1)), []);

  useEffect(() => {
    let cancelled = false;
    void fetchSeasons().then((response) => {
      if (!cancelled && response.success) setSeasons(response.data ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      seasonId ? fetchProducerLimit(seasonId, producerId) : Promise.resolve(null),
      fetchProducerPendingBalance(producerId),
      fetchProducerReceptions(producerId),
      fetchSettlements({ producerId, limit: 200 }).catch(() => null),
    ]).then(([limits, balance, list, liquidations]) => {
      if (cancelled) return;
      setLimit(limits?.success ? limits.data.row : null);
      setPending(balance.success && balance.data ? balance.data.receptions : []);
      setAdvances(balance.success && balance.data ? balance.data.advances : []);
      setSettlements(liquidations ? liquidations.data : []);
      setReceptions(list.success ? list.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, producerId, version]);

  const apply = async (change: Promise<{ success: boolean; error?: string }>, done: string) => {
    setMessage(null);
    const response = await change;
    setMessage(
      response.success
        ? { error: false, text: done }
        : { error: true, text: response.error ?? 'No se pudo guardar' },
    );
    if (response.success) {
      setEditing(false);
      notifyLimitsChanged();
    }
  };

  const inSeason = (id?: number) => seasonId === null || id === seasonId;
  const pendingHere = (pending ?? []).filter((reception) => inSeason(reception.seasonId));
  const receptionsHere = (receptions ?? [])
    .filter((reception) => inSeason(reception.seasonId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const advancesHere = advances.filter((advance) => inSeason(advance.seasonId));
  const advanceCapital = advancesHere.reduce((sum, advance) => sum + advance.amount, 0);
  const advanceInterest = advancesHere.reduce((sum, advance) => sum + advance.interest, 0);
  const pendingWithVat = pendingHere.reduce((sum, reception) => sum + reception.totalAmount, 0);
  // Misma fórmula que el saldo pendiente de finanzas: recepciones con IVA menos capital de anticipos
  const balance = pendingWithVat - advanceCapital;
  const settlementsHere = (settlements ?? [])
    .filter((settlement) => inSeason(settlement.seasonId))
    .sort((a, b) => (b.issuedAt ?? b.createdAt ?? '').localeCompare(a.issuedAt ?? a.createdAt ?? ''));
  const liquidated = settlementsHere.filter((settlement) => settlement.status === 'completed' && !settlement.deletedAt);
  const drafts = settlementsHere.filter((settlement) => settlement.status === 'draft' && !settlement.deletedAt);
  const liquidatedAmount = liquidated.reduce((sum, settlement) => sum + settlementAmount(settlement), 0);
  const worst = limit ? worstMeter(limit) : null;
  const notices = buildNotices({
    active: producer.isActive,
    worst,
    limit,
    pending: pendingHere,
    advances: advancesHere,
    advanceInterest,
    balance,
    drafts: drafts.length,
    deliveredKg: limit?.usedKg ?? 0,
    loaded: Boolean(pending && settlements && limit),
  });
  const hasLimit = Boolean(limit?.kg || limit?.clp);
  const seasonName = seasons.find((season) => season.id === seasonId)?.name;

  return (
    <section
      aria-label={`Productor ${producer.name}`}
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight">{producer.name}</h2>
          <p className="text-sm text-gray-500">
            {formatChileanRut(producer.rut)} · {producer.city} ·{' '}
            <span className={producer.isActive ? 'font-semibold text-emerald-700' : 'font-semibold'}>
              {producer.isActive ? 'Activo' : 'Inactivo'}
            </span>
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar detalle" className="font-semibold">
          <span className="text-sm text-sky-700 md:hidden">← Volver</span>
          <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
        </button>
      </header>

      <div className="flex items-end gap-2 px-4 pt-3">
        <div className="min-w-0 flex-1">
          <Select
            label="Temporada"
            options={seasons.map((season) => ({ id: season.id, label: season.name }))}
            value={seasonId}
            onChange={(value) => {
              setSeasonId(value === null ? null : Number(value));
              setEditing(false);
              setMessage(null);
            }}
          />
        </div>
        <Button type="button" variant="outlined" onClick={() => setShowFicha(true)}>
          Ficha completa
        </Button>
      </div>

      <div role="tablist" className="mt-3 flex gap-1 border-b border-gray-200 px-4">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`border-b-2 px-3 py-2 text-sm ${
              tab === id ? 'border-primary font-bold text-primary' : 'border-transparent text-gray-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-auto p-4">
        {message && <Alert variant={message.error ? 'error' : 'success'}>{message.text}</Alert>}

        {tab === 'summary' && (
          <>
            {notices.length > 0 && (
              <ul className="space-y-1.5" aria-label="Avisos">
                {notices.map((notice) => (
                  <li key={notice.text} className={`rounded-lg border px-3 py-2 text-sm ${NOTICE_STYLE[notice.tone]}`}>
                    {notice.text}
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-gray-200 p-3">
                <p className="text-xs text-gray-500">Entregado{seasonName ? ` · ${seasonName}` : ''}</p>
                <p className="text-xl font-bold tabular-nums">{formatQuantity(limit?.usedKg ?? 0, 'kg')}</p>
                <p className="text-xs text-gray-500">{formatQuantity(limit?.usedAmount ?? 0, 'clp')} sin IVA</p>
              </div>
              <div className="rounded-xl border border-gray-200 p-3">
                <p className="text-xs text-gray-500">Por liquidar</p>
                <p className="text-xl font-bold tabular-nums">{pending ? pendingHere.length : '…'}</p>
                <p className="text-xs text-gray-500">recepciones · {formatQuantity(pendingWithVat, 'clp')} con IVA</p>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <h3 className="text-sm font-semibold">Saldo estimado</h3>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${balance < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                {balance < 0 ? '−' : ''}
                {formatQuantity(Math.abs(balance), 'clp')}
              </p>
              <dl className="mt-2 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-gray-500">Recepciones por liquidar (con IVA)</dt>
                  <dd className="tabular-nums">{formatQuantity(pendingWithVat, 'clp')}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Anticipos (capital)</dt>
                  <dd className="tabular-nums">− {formatQuantity(advanceCapital, 'clp')}</dd>
                </div>
                <div className="flex justify-between text-xs">
                  <dt className="text-gray-500">Intereses de anticipos, aparte</dt>
                  <dd className="tabular-nums">{formatQuantity(advanceInterest, 'clp')}</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold">Anticipos vigentes</h3>
                <span className="text-sm text-gray-500">{advancesHere.length}</span>
              </div>
              {advancesHere.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">Sin anticipos pendientes en esta temporada.</p>
              ) : (
                <>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatQuantity(advanceCapital + advanceInterest, 'clp')}
                    <span className="ml-2 text-xs font-normal text-gray-500">capital + interés</span>
                  </p>
                  <ul className="mt-2 divide-y divide-gray-100 text-sm">
                    {advancesHere.slice(0, 3).map((advance) => (
                      <li key={advance.id} className="flex items-baseline justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate text-gray-700">
                          {advance.issueDate ? day(advance.issueDate) : '—'}
                          {advance.description ? ` · ${advance.description}` : ''}
                        </span>
                        <span className="shrink-0 tabular-nums">{formatQuantity(advance.totalPending, 'clp')}</span>
                      </li>
                    ))}
                  </ul>
                  {advancesHere.length > 3 && (
                    <p className="mt-1 text-xs text-gray-500">+ {advancesHere.length - 3} más en la ficha completa.</p>
                  )}
                </>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold">Liquidaciones</h3>
                <span className="text-sm text-gray-500">
                  {liquidated.length} liquidadas{drafts.length > 0 ? ` · ${drafts.length} en borrador` : ''}
                </span>
              </div>
              {!settlements ? (
                <p className="mt-2 text-sm text-gray-500">Cargando…</p>
              ) : settlementsHere.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">Sin liquidaciones en esta temporada.</p>
              ) : (
                <>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatQuantity(liquidatedAmount, 'clp')}
                    <span className="ml-2 text-xs font-normal text-gray-500">liquidado</span>
                  </p>
                  <ul className="mt-2 divide-y divide-gray-100 text-sm">
                    {settlementsHere.slice(0, 3).map((settlement) => {
                      const annulled = Boolean(settlement.deletedAt);
                      const label = annulled
                        ? 'Anulada'
                        : settlement.status === 'completed'
                          ? 'Liquidada'
                          : settlement.status === 'draft'
                            ? 'Borrador'
                            : 'Cancelada';
                      return (
                        <li key={settlement.id} className="flex items-baseline justify-between gap-3 py-1.5">
                          <span className="text-gray-700">
                            N° {settlement.id} · {day(settlement.issuedAt ?? settlement.createdAt ?? '')}{' '}
                            <span className={`text-xs font-semibold ${label === 'Liquidada' ? 'text-emerald-700' : 'text-gray-500'}`}>
                              {label}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums">{formatQuantity(settlementAmount(settlement), 'clp')}</span>
                        </li>
                      );
                    })}
                  </ul>
                  {settlementsHere.length > 3 && (
                    <p className="mt-1 text-xs text-gray-500">+ {settlementsHere.length - 3} más en la ficha completa.</p>
                  )}
                </>
              )}
            </div>

            <div className="rounded-xl border border-gray-200 p-4">
              <div className="flex items-baseline justify-between">
                <h3 className="text-sm font-semibold">Límite de compra</h3>
                {worst && (
                  <span className="text-sm font-semibold" style={{ color: LEVEL_COLOR[worst.level] }}>
                    {LEVEL_LABEL[worst.level]}
                  </span>
                )}
              </div>
              {hasLimit && limit ? (
                <div className="mt-3 space-y-3">
                  <Bar kind="kg" meter={limit.kg} />
                  <Bar kind="clp" meter={limit.clp} />
                </div>
              ) : (
                <p className="mt-2 text-sm text-gray-500">Sin límite en esta temporada.</p>
              )}
              {isAdmin && seasonId && limit && (
                <div className="mt-3">
                  {editing ? (
                    <LimitForm
                      key={`${limit.kg?.limit}-${limit.clp?.limit}`}
                      current={limit}
                      onSave={(amounts) => apply(savePurchaseLimit(seasonId, producerId, amounts), 'Límites guardados')}
                      onRemove={() => apply(removePurchaseLimit(seasonId, producerId), 'Límites quitados')}
                    />
                  ) : (
                    <Button type="button" variant="outlined" size="sm" onClick={() => setEditing(true)}>
                      {hasLimit ? 'Editar límite' : 'Definir límite'}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'receptions' && (
          <>
            <p className="text-sm text-gray-500">
              Recepciones de {seasonName ?? 'todas las temporadas'} ({receptionsHere.length})
            </p>
            {!receptions ? (
              <p className="text-sm text-gray-500">Cargando…</p>
            ) : receptionsHere.length === 0 ? (
              <p className="text-sm text-gray-500">Sin recepciones en esta temporada.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-200 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="py-2">N°</th>
                    <th>Fecha</th>
                    <th className="text-right">Paddy neto</th>
                    <th className="text-right">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {receptionsHere.slice(0, 15).map((reception) => (
                    <tr key={reception.id} className="border-b border-gray-100">
                      <td className="py-2">{reception.id}</td>
                      <td>{day(reception.createdAt)}</td>
                      <td className="text-right tabular-nums">{formatQuantity(reception.paddyNetWeight, 'kg')}</td>
                      <td className={`text-right font-semibold ${STATUS_COLOR[reception.status]}`}>
                        {STATUS_LABEL[reception.status]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {receptionsHere.length > 15 && (
              <p className="text-xs text-gray-500">Se muestran las 15 más recientes. El resto está en la ficha completa.</p>
            )}
          </>
        )}

        {tab === 'data' && (
          <dl className="grid grid-cols-[110px_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
            <dt className="text-gray-500">Contacto</dt>
            <dd>{producer.contactPerson || '—'}</dd>
            <dt className="text-gray-500">Teléfono</dt>
            <dd>{producer.phone || '—'}</dd>
            <dt className="text-gray-500">Correo</dt>
            <dd className="break-words">{producer.email || '—'}</dd>
            <dt className="text-gray-500">Dirección</dt>
            <dd>{[producer.address, producer.city].filter(Boolean).join(', ') || '—'}</dd>
            <dt className="text-gray-500">Cuentas</dt>
            <dd>
              {producer.bankAccounts?.length
                ? producer.bankAccounts.map((account) => (
                    <span key={`${account.bankCode}-${account.accountNumber}`} className="block">
                      {account.bankName} · {account.accountTypeName} · {account.accountNumber}
                      {account.isDefault && ' (predeterminada)'}
                    </span>
                  ))
                : 'Sin registrar'}
            </dd>
          </dl>
        )}
      </div>

      <ProducerDetailDialog open={showFicha} producer={producer} onClose={() => setShowFicha(false)} />
    </section>
  );
}
