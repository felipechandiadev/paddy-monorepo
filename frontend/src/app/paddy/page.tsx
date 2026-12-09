import Link from 'next/link';
import DashboardCard from '@/features/dashboard/components/DashboardCard';
import dashboardStyles from '@/features/dashboard/components/dashboard.module.css';
import DashboardSlider from '@/features/receptions/components/DashboardSlider';
import PendingReceptionsCard from '@/features/receptions/components/PendingReceptionsCard';
import { fetchReceptions } from '@/features/receptions/actions/fetch.action';
import { fetchProducers } from '@/features/producers/actions/producers.action';
import {
  fetchAdvanceSeasonOptions,
  fetchAdvances,
  fetchSettlements,
  fetchTransactions,
} from '@/features/finances/actions/finances.action';
import { Transaction } from '@/features/finances/types/finances.types';
import { fetchDashboardStats } from '@/features/reports/actions/reports.action';
import { resolveDashboardSeasonId } from '@/features/reports/utils/resolveDashboardSeasonId';

export const dynamic = 'force-dynamic';

interface MetricCard {
  id: string;
  label: string;
  value: string;
  supporting: string;
}

const currencyFormatter = new Intl.NumberFormat('es-CL', {
  style: 'currency',
  currency: 'CLP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('es-CL', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat('es-CL', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const datetimeFormatter = new Intl.DateTimeFormat('es-CL', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function sumBy<T>(items: T[], selector: (item: T) => number): number {
  return items.reduce((total, item) => total + selector(item), 0);
}

function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

function formatNumber(value: number): string {
  return numberFormatter.format(Number.isFinite(value) ? value : 0);
}

function formatPercent(value: number): string {
  return percentFormatter.format(Number.isFinite(value) ? value : 0);
}

function getTransactionTypeLabel(type: Transaction['type']): string {
  const labels: Record<Transaction['type'], string> = {
    advance: 'Anticipo',
    payment: 'Pago',
    deduction: 'Descuento',
    interest: 'Interes',
    refund: 'Devolucion',
    settlement: 'Liquidacion',
  };

  return labels[type] ?? 'Movimiento';
}

export default async function PaddyPage() {
  const seasonsResult = await fetchAdvanceSeasonOptions();
  const dashboardSeasonId = resolveDashboardSeasonId(seasonsResult.data ?? []);

  const [
    producersResult,
    advancesResult,
    settlementsResult,
    transactionsResult,
    dashboardStatsResult,
    analyzedReceptionsResult,
    settledReceptionsResult,
    cancelledReceptionsResult,
  ] = await Promise.all([
    fetchProducers({ page: 1, limit: 10 }),
    fetchAdvances(),
    fetchSettlements(),
    fetchTransactions(),
    fetchDashboardStats(
      dashboardSeasonId ? { seasonId: dashboardSeasonId } : {},
    ),
    fetchReceptions({ status: 'analyzed', includeDeleted: false, page: 1, limit: 1 }),
    fetchReceptions({ status: 'settled', includeDeleted: false, page: 1, limit: 1 }),
    fetchReceptions({ status: 'cancelled', includeDeleted: false, page: 1, limit: 1 }),
  ]);

  const dashboardStats = dashboardStatsResult.success ? dashboardStatsResult.data : null;
  const inventoryBook = dashboardStats?.inventoryBook ?? null;

  const producersCount = producersResult.total;

  const analyzedReceptions =
    dashboardStats?.analyzedReceptions ?? analyzedReceptionsResult.total;
  const settledReceptions =
    dashboardStats?.settledReceptions ?? settledReceptionsResult.total;
  const cancelledReceptions = cancelledReceptionsResult.total;
  const totalReceptions =
    dashboardStats?.totalReceptions ??
    analyzedReceptions + settledReceptions + cancelledReceptions;

  const depositoKg = inventoryBook?.depositoKg ?? 0;
  const liquidadoKg = inventoryBook?.propioKg ?? 0;
  const totalTemporadaKg = inventoryBook?.totalKg ?? 0;
  const inventorySeasonLabel = dashboardStats?.season?.name ?? 'temporada';

  const advances = advancesResult.data;
  const paidAdvances = advances.filter((advance) => advance.status === 'paid');
  const settledAdvances = advances.filter((advance) => advance.status === 'settled');
  const activeAdvanceExposure = sumBy(
    paidAdvances,
    (advance) => advance.amount + advance.accruedInterest,
  );

  const settlements = settlementsResult.data;
  const completedSettlements = settlements.filter(
    (settlement) => settlement.status === 'completed',
  );
  const draftSettlements = settlements.filter((settlement) => settlement.status === 'draft');

  const completedLiquidationAmount = sumBy(
    completedSettlements,
    (settlement) => settlement.liquidationTotal,
  );
  const pendingDraftAmount = sumBy(draftSettlements, (settlement) => settlement.amountDue);

  const operationCoverage =
    totalTemporadaKg > 0 ? liquidadoKg / totalTemporadaKg : 0;
  const settlementCompletionRate =
    settlements.length > 0 ? completedSettlements.length / settlements.length : 0;
  const averageCompletedSettlement =
    completedSettlements.length > 0
      ? completedLiquidationAmount / completedSettlements.length
      : 0;

  const capitalAdvanced = sumBy(advances, (advance) => advance.amount);
  const accruedInterest = sumBy(
    advances.filter((advance) => advance.status !== 'cancelled'),
    (advance) => advance.accruedInterest,
  );

  const liquidationsByProducer = completedSettlements.reduce<Map<string, number>>(
    (accumulator, settlement) => {
      const producerName =
        settlement.producer?.name?.trim() || `Productor #${settlement.producerId}`;
      const currentTotal = accumulator.get(producerName) ?? 0;
      accumulator.set(producerName, currentTotal + settlement.liquidationTotal);
      return accumulator;
    },
    new Map(),
  );

  const topLiquidationProducers = Array.from(liquidationsByProducer.entries())
    .map(([producer, amount]) => ({ producer, amount }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5);

  const topProducerAmount = topLiquidationProducers[0]?.amount ?? 0;

  const recentTransactions = [...transactionsResult.data]
    .sort((a, b) => {
      const firstDate = new Date(a.transactionDate).getTime();
      const secondDate = new Date(b.transactionDate).getTime();
      return secondDate - firstDate;
    })
    .slice(0, 6);

  const dashboardMetrics: MetricCard[] = [
    {
      id: 'producers',
      label: 'Productores registrados',
      value: formatNumber(producersCount),
      supporting: `${formatNumber(analyzedReceptions)} recepciones analizadas`,
    },
    {
      id: 'receptions',
      label: 'Recepciones totales',
      value: formatNumber(totalReceptions),
      supporting: `${formatNumber(settledReceptions)} liquidadas`,
    },
    {
      id: 'completed-settlements',
      label: 'Liquidaciones completadas',
      value: formatNumber(completedSettlements.length),
      supporting: `${formatPercent(settlementCompletionRate)} del total emitido`,
    },
    {
      id: 'liquidated-amount',
      label: 'Monto liquidado',
      value: formatCurrency(completedLiquidationAmount),
      supporting: `Promedio ${formatCurrency(averageCompletedSettlement)} por liquidacion`,
    },
    {
      id: 'active-advances',
      label: 'Anticipos vigentes',
      value: formatNumber(paidAdvances.length),
      supporting: `${formatCurrency(activeAdvanceExposure)} de exposicion activa`,
    },
    {
      id: 'capital-advanced',
      label: 'Capital anticipado acumulado',
      value: formatCurrency(capitalAdvanced),
      supporting: `${formatCurrency(accruedInterest)} en intereses devengados`,
    },
  ];

  return (
    <DashboardSlider>
    <div className="space-y-6 p-5 md:space-y-8 md:p-10">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-[36px] font-bold leading-tight tracking-tight text-[#111827]">
            Bienvenido a Paddy
          </h1>
          <p className="mt-2 text-base text-[#4b5563]">
            Sistema de Gestión de Recepción y Finanzas de Arroz
          </p>
        </div>
        <p className="text-[13px] text-[#4b5563]">
          Última actualización:{' '}
          <strong className="text-[#111827]">{datetimeFormatter.format(new Date())}</strong>
        </p>
      </header>

      <section className={dashboardStyles.grid} aria-label="Indicadores">
        <DashboardCard
          tone="operation"
          title="Estado operacional"
          value={`${formatPercent(operationCoverage)} comprado`}
          supporting={`Libro de existencias · ${inventorySeasonLabel}`}
        />
        <PendingReceptionsCard
          count={analyzedReceptions}
          seasonId={dashboardStats?.season?.id ?? dashboardSeasonId ?? undefined}
          seasonLabel={inventorySeasonLabel}
        />
        <DashboardCard
          tone="operation"
          title="Recepcionados (no liquidados)"
          value={`${formatNumber(depositoKg)} kg`}
          supporting="Saldo depósito · paddy neto recibido"
        />
        <DashboardCard
          tone="operation"
          title="Liquidados"
          value={`${formatNumber(liquidadoKg)} kg`}
          supporting="Saldo propio · liquidaciones completadas"
        />
        <DashboardCard
          tone="operation"
          title="Total temporada"
          value={`${formatNumber(totalTemporadaKg)} kg`}
          supporting={`Total recibido · ${inventorySeasonLabel}`}
        />
        {dashboardMetrics.map((metric) => (
          <DashboardCard
            key={metric.id}
            tone="totals"
            title={metric.label}
            value={metric.value}
            supporting={metric.supporting}
          />
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 dash-split-grid">
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dash-split-main">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Top productores por monto liquidado</h2>
            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
              Ultimas liquidaciones
            </span>
          </div>
          <div className="mt-5 space-y-3">
            {topLiquidationProducers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-sm text-gray-600">
                No hay liquidaciones completadas para mostrar ranking.
              </p>
            ) : (
              topLiquidationProducers.map((producer) => {
                const width =
                  topProducerAmount > 0
                    ? Math.max((producer.amount / topProducerAmount) * 100, 8)
                    : 8;

                return (
                  <div key={producer.producer}>
                    <div className="mb-1 flex items-center justify-between gap-3 text-sm">
                      <p className="truncate font-medium text-foreground">{producer.producer}</p>
                      <p className="font-semibold text-gray-700">{formatCurrency(producer.amount)}</p>
                    </div>
                    <div className="h-2 w-full rounded-full bg-gray-100">
                      <div
                        className="h-2 rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm dash-split-side">
          <h2 className="text-lg font-semibold text-foreground">Pulso financiero</h2>
          <div className="mt-4 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
              <span className="text-gray-600">Saldo en borradores</span>
              <span className="font-semibold text-gray-900">{formatCurrency(pendingDraftAmount)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
              <span className="text-gray-600">Anticipos liquidados</span>
              <span className="font-semibold text-gray-900">{formatNumber(settledAdvances.length)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
              <span className="text-gray-600">Recepciones anuladas</span>
              <span className="font-semibold text-gray-900">{formatNumber(cancelledReceptions)}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3">
              <span className="text-gray-600">Movimientos registrados</span>
              <span className="font-semibold text-gray-900">{formatNumber(transactionsResult.total)}</span>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Link
              href="/paddy/finances/settlements"
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
            >
              Ver liquidaciones
            </Link>
            <Link
              href="/paddy/finances/advances"
              className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-center text-sm font-semibold text-sky-700 transition hover:bg-sky-100"
            >
              Ver anticipos
            </Link>
          </div>
        </article>
      </section>

      <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">Actividad reciente</h2>
          <Link
            href="/paddy/finances/payments"
            className="text-sm font-semibold text-sky-700 hover:text-sky-800"
          >
            Ir a pagos
          </Link>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-2 py-3">Fecha</th>
                <th className="px-2 py-3">Tipo</th>
                <th className="px-2 py-3">Productor</th>
                <th className="px-2 py-3 text-right">Monto</th>
              </tr>
            </thead>
            <tbody>
              {recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-2 py-6 text-center text-gray-500">
                    No hay movimientos recientes.
                  </td>
                </tr>
              ) : (
                recentTransactions.map((transaction) => (
                  <tr key={transaction.id} className="border-b border-gray-100 last:border-b-0">
                    <td className="px-2 py-3 text-gray-700">
                      {datetimeFormatter.format(new Date(transaction.transactionDate))}
                    </td>
                    <td className="px-2 py-3">
                      <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                        {getTransactionTypeLabel(transaction.type)}
                      </span>
                    </td>
                    <td className="px-2 py-3 text-gray-700">
                      {transaction.producer?.name || `Productor #${transaction.producerId}`}
                    </td>
                    <td className="px-2 py-3 text-right font-semibold text-gray-900">
                      {formatCurrency(transaction.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
    </DashboardSlider>
  );
}
