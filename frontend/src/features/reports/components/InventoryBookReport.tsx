'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { signOut, useSession } from 'next-auth/react';
import { useReactToPrint } from 'react-to-print';
import Select, { Option } from '@/shared/components/ui/Select/Select';
import IconButton from '@/shared/components/ui/IconButton/IconButton';
import Alert from '@/shared/components/ui/Alert/Alert';
import { AdvanceSeasonOption } from '@/features/finances/types/finances.types';
import {
  fetchInventoryBookReport,
  fetchInventoryBookSeasonSummary,
  exportInventoryBookExcel,
} from '../actions/reports.action';
import {
  InventoryBookMovementItem,
  InventoryBookMonthlyReportResponse,
  InventoryBookSeasonSummaryItem,
  InventoryBookSeasonSummaryResponse,
} from '../types/reports.types';
import PrintableReportTable, {
  PrintableReportTableColumn,
} from './common/PrintableReportTable';
import ReportSummaryCard from './common/ReportSummaryCard';
import {
  formatDateValue,
  mapSeasonOptions,
  toOptionalNumber,
} from './common/reportUtils';
import InventoryBookMonthSummaryTable from './common/InventoryBookMonthSummaryTable';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';
import styles from './InventoryBookReport.module.css';

interface InventoryBookReportProps {
  seasons: AdvanceSeasonOption[];
  initialSeasonId?: number;
  initialPrintDateLabel: string;
}

interface InventoryBookUIFilters {
  seasonId?: number;
  month?: string;
}

function formatMonthLabel(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) {
    return monthKey;
  }

  const parsed = new Date(`${monthKey}-01T12:00:00`);

  if (Number.isNaN(parsed.getTime())) {
    return monthKey;
  }

  return parsed.toLocaleDateString('es-CL', {
    month: 'long',
    year: 'numeric',
  });
}

function toMonthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function toNumeric(value: number | null | undefined): number {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return 0;
  }

  return Number(value);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function hasText(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const InventoryBookReport: React.FC<InventoryBookReportProps> = ({
  seasons,
  initialSeasonId,
  initialPrintDateLabel,
}) => {
  const reportPrintRef = useRef<HTMLDivElement>(null);
  const { data: session } = useSession();

  const [filters, setFilters] = useState<InventoryBookUIFilters>({
    seasonId: initialSeasonId ?? seasons[0]?.id,
    month: undefined,
  });
  const [report, setReport] = useState<InventoryBookMonthlyReportResponse | null>(null);
  const [seasonSummary, setSeasonSummary] = useState<InventoryBookSeasonSummaryResponse | null>(
    null,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingReconciliation, setIsExportingReconciliation] = useState(false);

  const numberFormatter = useMemo(
    () =>
      new Intl.NumberFormat('es-CL', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      }),
    [],
  );

  const currencyFormatter = useMemo(
    () =>
      new Intl.NumberFormat('es-CL', {
        style: 'currency',
        currency: 'CLP',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }),
    [],
  );

  const seasonOptions = useMemo(() => mapSeasonOptions(seasons), [seasons]);

  const monthOptions = useMemo<Option[]>(() => {
    const mapped = (seasonSummary?.monthly ?? []).map((item) => ({
      id: item.month,
      label: formatMonthLabel(item.month),
    }));

    if (mapped.length > 0) {
      return mapped;
    }

    if (filters.month) {
      return [{ id: filters.month, label: formatMonthLabel(filters.month) }];
    }

    return [];
  }, [filters.month, seasonSummary?.monthly]);

  const handlePrint = useReactToPrint({
    contentRef: reportPrintRef,
    documentTitle: `Libro-Existencias-${report?.season?.name ?? 'temporada'}-${report?.month ?? ''}`,
  });

  const handleSessionExpired = useCallback(async () => {
    setReport(null);
    setSeasonSummary(null);
    setError('Tu sesión expiró. Serás redirigido al inicio de sesión.');
    await signOut({ callbackUrl: '/' });
  }, []);

  const handleExportExcel = useCallback(async () => {
    if (!filters.seasonId || !filters.month) {
      setExportError('Debe seleccionar temporada y mes para exportar.');
      return;
    }

    setExportError(null);
    setIsExporting(true);

    try {
      const result = await exportInventoryBookExcel(filters.seasonId, filters.month);

      if (result.error === 'SESSION_EXPIRED') {
        await handleSessionExpired();
        return;
      }

      if (!result.success || !result.data) {
        setExportError(result.error || 'No fue posible exportar el Libro de Existencias a Excel.');
        return;
      }

      const bytes = result.data;
      // Copia explícita: Blob/TS estricto no aceptan Uint8Array<ArrayBufferLike> ni SharedArrayBuffer.
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const blob = new Blob([copy], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = result.fileName || 'libro-existencias.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : 'No fue posible exportar el Libro de Existencias a Excel.',
      );
    } finally {
      setIsExporting(false);
    }
  }, [filters.seasonId, filters.month, handleSessionExpired]);

  const handleExportReconciliationSettlements = useCallback(async () => {
    if (!filters.seasonId) {
      setExportError('Debe seleccionar una temporada para exportar la conciliación.');
      return;
    }

    setExportError(null);
    setIsExportingReconciliation(true);

    try {
      const params = new URLSearchParams({
        reconciliation: 'true',
        seasonId: String(filters.seasonId),
        status: 'completed',
        includeDeleted: 'false',
      });

      const response = await fetch(`/api/settlements/export?${params.toString()}`, {
        method: 'GET',
      });

      if (!response.ok) {
        let message = 'No fue posible exportar liquidaciones para conciliación.';
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const payload = await response.json().catch(() => null);
          if (payload?.error) {
            message = payload.error;
          }
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const contentDisposition = response.headers.get('content-disposition') || '';
      const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
      const plainMatch = contentDisposition.match(/filename=\"?([^\";]+)\"?/i);
      let fileName = 'liquidaciones-conciliacion.xlsx';
      if (utf8Match?.[1]) {
        try {
          fileName = decodeURIComponent(utf8Match[1]);
        } catch {
          fileName = utf8Match[1];
        }
      } else if (plainMatch?.[1]) {
        fileName = plainMatch[1];
      }

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      setExportError(
        error instanceof Error
          ? error.message
          : 'No fue posible exportar liquidaciones para conciliación.',
      );
    } finally {
      setIsExportingReconciliation(false);
    }
  }, [filters.seasonId]);

  const runReport = useCallback(async () => {
    const seasonId = filters.seasonId;

    if (!seasonId) {
      setError('Debes seleccionar una temporada para generar el reporte.');
      return;
    }

    setLoading(true);
    setError(null);

    const summaryResult = await fetchInventoryBookSeasonSummary({ seasonId });

    if (summaryResult.error === 'SESSION_EXPIRED') {
      setLoading(false);
      await handleSessionExpired();
      return;
    }

    if (!summaryResult.success || !summaryResult.data) {
      setSeasonSummary(null);
      setReport(null);
      setError(
        summaryResult.error ||
          'No fue posible obtener el resumen de temporada del Libro de Existencias.',
      );
      setLoading(false);
      return;
    }

    const availableMonths = summaryResult.data.monthly.map((item) => item.month);
    const fallbackMonth =
      availableMonths[availableMonths.length - 1] ?? toMonthKey(new Date());
    const selectedMonth =
      filters.month && availableMonths.includes(filters.month)
        ? filters.month
        : fallbackMonth;

    if (!selectedMonth) {
      setSeasonSummary(summaryResult.data);
      setReport(null);
      setError('No hay meses disponibles para la temporada seleccionada.');
      setLoading(false);
      return;
    }

    if (selectedMonth !== filters.month) {
      setFilters((prev) => ({
        ...prev,
        month: selectedMonth,
      }));
    }

    const monthlyResult = await fetchInventoryBookReport({
      seasonId,
      month: selectedMonth,
    });

    if (monthlyResult.error === 'SESSION_EXPIRED') {
      setLoading(false);
      await handleSessionExpired();
      return;
    }

    if (!monthlyResult.success || !monthlyResult.data) {
      setSeasonSummary(summaryResult.data);
      setReport(null);
      setError(
        monthlyResult.error || 'No fue posible obtener el detalle mensual del Libro de Existencias.',
      );
      setLoading(false);
      return;
    }

    setSeasonSummary(summaryResult.data);
    setReport(monthlyResult.data);
    setLoading(false);
  }, [filters.month, filters.seasonId, handleSessionExpired]);

  useEffect(() => {
    if (!filters.seasonId) {
      return;
    }

    void runReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.seasonId, filters.month]);

  const movementColumns = useMemo<PrintableReportTableColumn<InventoryBookMovementItem>[]>(
    () => [
      {
        key: 'movementType',
        label: 'Mov.',
        width: '3.25rem',
        render: (row) => {
          const text = row.movementType === 'RECEPTION' ? 'Recepción' : 'Compra';
          return (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium print:rounded-none print:px-0 print:py-0 print:bg-transparent print:text-[7px] print:font-normal ${
                row.movementType === 'RECEPTION'
                  ? 'bg-green-100 text-green-800 print:text-neutral-900'
                  : 'bg-blue-100 text-blue-800 print:text-neutral-900'
              }`}
            >
              {text}
            </span>
          );
        },
      },
      {
        key: 'date',
        label: 'Fecha',
        width: '6.5rem',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) => formatDateValue(row.date),
      },
      {
        key: 'receptionId',
        label: 'Guía Rec.',
        width: '3.25rem',
        render: (row) =>
          row.movementType === 'RECEPTION' && row.receptionId != null
            ? String(row.receptionId)
            : null,
      },
      {
        key: 'rut',
        label: 'RUT',
        width: '5.5rem',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap',
        render: (row) => (hasText(row.rut) ? formatChileanRut(row.rut) : null),
      },
      {
        key: 'producerName',
        label: 'Agricultor',
        width: '7.5rem',
        render: (row) => (hasText(row.producerName) ? row.producerName : null),
      },
      {
        key: 'dispatchGuide',
        label: 'Guía Desp.',
        width: '3.5rem',
        render: (row) =>
          row.movementType === 'RECEPTION' && hasText(row.dispatchGuide)
            ? row.dispatchGuide
            : null,
      },
      {
        key: 'receivedKg',
        label: 'Kg Rec.',
        width: '4.25rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) =>
          row.movementType === 'RECEPTION' &&
          row.receivedKg !== null &&
          row.receivedKg !== undefined
            ? numberFormatter.format(row.receivedKg)
            : null,
      },
      {
        key: 'purchaseInvoice',
        label: 'Fact. Compra',
        width: '4.5rem',
        render: (row) =>
          row.movementType === 'PURCHASE' && hasText(row.purchaseInvoice)
            ? row.purchaseInvoice
            : null,
      },
      {
        key: 'purchasedKg',
        label: 'Kg Compra',
        width: '4.25rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) =>
          row.movementType === 'PURCHASE' &&
          row.purchasedKg !== null &&
          row.purchasedKg !== undefined
            ? numberFormatter.format(row.purchasedKg)
            : null,
      },
      {
        key: 'pricePerKg',
        label: 'Precio/kg',
        width: '4.5rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) => {
          if (
            row.movementType === 'PURCHASE' &&
            row.purchasedKg &&
            row.totalAmount !== null &&
            row.totalAmount !== undefined &&
            row.totalAmount > 0
          ) {
            const pricePerKg =
              row.pricePerKg !== null && row.pricePerKg !== undefined
                ? row.pricePerKg
                : row.totalAmount / row.purchasedKg;
            return currencyFormatter.format(pricePerKg);
          }
          return null;
        },
      },
      {
        key: 'totalAmount',
        label: 'Total neto',
        width: '5.25rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) =>
          row.movementType === 'PURCHASE' &&
          row.totalAmount !== null &&
          row.totalAmount !== undefined
            ? currencyFormatter.format(row.totalAmount)
            : null,
      },
      {
        key: 'depositoBalanceAfter',
        label: 'Saldo Dep.',
        width: '5rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) =>
          row.depositoBalanceAfter !== undefined && row.depositoBalanceAfter !== null
            ? numberFormatter.format(row.depositoBalanceAfter)
            : null,
      },
      {
        key: 'propioBalanceAfter',
        label: 'Saldo Prop.',
        width: '5rem',
        align: 'right',
        headerClassName: 'whitespace-nowrap',
        cellClassName: 'whitespace-nowrap tabular-nums',
        render: (row) =>
          row.propioBalanceAfter !== undefined && row.propioBalanceAfter !== null
            ? numberFormatter.format(row.propioBalanceAfter)
            : null,
      },
    ],
    [currencyFormatter, numberFormatter],
  );

  const monthlySummaryColumns = useMemo<
    PrintableReportTableColumn<InventoryBookSeasonSummaryItem>[]
  >(
    () => [
      {
        key: 'month',
        label: 'Mes',
        render: (row) => formatMonthLabel(row.month),
      },
      {
        key: 'previousDeposito',
        label: 'Saldo Ant. Depósito',
        align: 'right',
        render: (row) => numberFormatter.format(row.previousBalance.deposito),
      },
      {
        key: 'previousPropio',
        label: 'Saldo Ant. Propio',
        align: 'right',
        render: (row) => numberFormatter.format(row.previousBalance.propio),
      },
      {
        key: 'receivedKg',
        label: 'Recibido (kg)',
        align: 'right',
        render: (row) => numberFormatter.format(row.receivedKg),
      },
      {
        key: 'purchasedKg',
        label: 'Comprado (kg)',
        align: 'right',
        render: (row) => numberFormatter.format(row.purchasedKg),
      },
      {
        key: 'closingDeposito',
        label: 'Cierre Depósito',
        align: 'right',
        render: (row) => numberFormatter.format(row.closingBalance.deposito),
      },
      {
        key: 'closingPropio',
        label: 'Cierre Propio',
        align: 'right',
        render: (row) => numberFormatter.format(row.closingBalance.propio),
      },
      {
        key: 'closingTotal',
        label: 'Cierre Total',
        align: 'right',
        render: (row) => numberFormatter.format(row.closingBalance.total),
      },
    ],
    [numberFormatter],
  );

  const filteredMovements = useMemo(() => {
    if (!report) {
      return [] as InventoryBookMovementItem[];
    }

    return report.movements;
  }, [report]);

  const monthSummary = useMemo(() => {
    if (!report) {
      return null;
    }

    const { summary } = report;

    return {
      previousBalance: {
        deposito: round2(toNumeric(summary.previousBalance.deposito)),
        propio: round2(toNumeric(summary.previousBalance.propio)),
        total: round2(toNumeric(summary.previousBalance.total)),
      },
      receivedKg: round2(toNumeric(summary.receivedKg)),
      purchasedKg: round2(toNumeric(summary.purchasedKg)),
      closingBalance: {
        deposito: round2(toNumeric(summary.closingBalance.deposito)),
        propio: round2(toNumeric(summary.closingBalance.propio)),
        total: round2(toNumeric(summary.closingBalance.total)),
      },
    };
  }, [report]);

  return (
    <div className="flex flex-col gap-6 p-6 print:p-0 print:gap-4">
      <div className="flex flex-col gap-1 print:hidden">
        <h1 className="text-2xl font-semibold text-foreground">Libro de Existencias</h1>
        <p className="text-sm text-neutral-500">
          Control de stock por mes: recibido por fecha de recepción (paddy neto); comprado por
          fecha de liquidación (settledAt) de liquidaciones completadas. Use el export de
          conciliación para comparar con &quot;Paddy comprado (kg)&quot; del Excel.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 items-end md:grid-cols-2 xl:grid-cols-2 print:hidden">
        <Select
          label="Temporada"
          options={seasonOptions}
          value={filters.seasonId ?? null}
          onChange={(value) => {
            setFilters({
              seasonId: toOptionalNumber(value),
              month: undefined,
            });
            setSeasonSummary(null);
            setReport(null);
          }}
        />

        <Select
          label="Mes"
          options={monthOptions}
          value={filters.month ?? null}
          onChange={(value) =>
            setFilters((prev) => ({
              ...prev,
              month: value ? String(value) : undefined,
            }))
          }
          disabled={monthOptions.length === 0}
        />
      </div>

      <div className="flex justify-end gap-2 print:hidden">
        <IconButton
          icon="print"
          variant="basicSecondary"
          disabled={!report || loading}
          onClick={() => handlePrint()}
          ariaLabel="Imprimir"
        />
        <IconButton
          icon="file_download"
          variant="basicSecondary"
          disabled={!report || loading || isExporting}
          isLoading={isExporting}
          onClick={() => void handleExportExcel()}
          ariaLabel="Descargar Excel del libro"
          title="Descargar Libro de Existencias (mes)"
        />
        <IconButton
          icon="table_chart"
          variant="basicSecondary"
          disabled={!filters.seasonId || loading || isExportingReconciliation}
          isLoading={isExportingReconciliation}
          onClick={() => void handleExportReconciliationSettlements()}
          ariaLabel="Exportar liquidaciones para conciliación"
          title="Liquidaciones completadas de la temporada (alineado al libro)"
        />
        <IconButton
          icon="bar_chart"
          variant="ghost"
          isLoading={loading}
          disabled={!filters.seasonId}
          onClick={() => void runReport()}
          ariaLabel="Generar Reporte"
        />
      </div>

      {error && !loading && <Alert variant="error">Error al generar el reporte: {error}</Alert>}
      {exportError && <Alert variant="error">Error al exportar: {exportError}</Alert>}

      {loading && (
        <div className="flex items-center justify-center py-16 text-neutral-500">
          <span className="text-sm">Calculando libro de existencias…</span>
        </div>
      )}

      {!loading && !error && report && filteredMovements.length === 0 && (
        <Alert variant="info">
          No hay movimientos para el mes seleccionado.
        </Alert>
      )}

      {!loading && report && seasonSummary && (
        <div ref={reportPrintRef} className={`flex flex-col gap-6 print:gap-1 print:${styles.sheet}`}>
          {/* Professional Print Header - Print Only */}
          <div className={`hidden print:block ${styles.sheet}`}>
            <header className={styles.companyHeader}>
              <div>
                <p className={styles.companyKicker}>Sociedad Comercial e Industrial</p>
                <h1 className={styles.companyName}>Aparicio y Garcia Ltda</h1>
                <p className={styles.companyAddress}>Panamericana Sur km 342</p>
                <p className={styles.companyAddress}>Parral, Chile</p>
              </div>
              <div className={styles.documentMeta}>
                <h2 className={styles.documentTitle}>LIBRO DE EXISTENCIAS</h2>
                <p className={styles.documentDate} suppressHydrationWarning>
                  Impreso: {initialPrintDateLabel}
                </p>
                <p className={styles.documentSubtitle}>
                  Temporada: {report.season.name}
                </p>
              </div>
            </header>

            <div className={styles.separator} />
          </div>

          {/* Web Content and Print Content - Show in both modes */}
          <div className={`print:${styles.sheet}`}>
            <div className={styles.reportInfoGrid}>
              <div className={styles.infoBlock}>
                <div className={styles.infoLabel}>Período</div>
                <div className={styles.infoValue}>{formatMonthLabel(report.month)}</div>
              </div>
              <div className={styles.infoBlock}>
                <div className={styles.infoLabel}>Movimientos</div>
                <div className={styles.infoValue}>{filteredMovements.length}</div>
              </div>
            </div>

            {monthSummary && (
              <InventoryBookMonthSummaryTable
                previousBalance={monthSummary.previousBalance}
                receivedKg={monthSummary.receivedKg}
                purchasedKg={monthSummary.purchasedKg}
                closingBalance={monthSummary.closingBalance}
                formatKg={(value) => numberFormatter.format(value)}
              />
            )}

            <div className={styles.tableSection}>
              <PrintableReportTable<InventoryBookMovementItem>
                title="Movimientos del Mes"
                subtitle="Recepciones y compras consolidadas por liquidación del mes seleccionado."
                columns={movementColumns}
                rows={filteredMovements}
                emptyMessage="Sin movimientos para el mes seleccionado."
                borderedGrid
                compact
              />
            </div>

            <div className={`${styles.tableSection} print:mt-2`}>
              <PrintableReportTable<InventoryBookSeasonSummaryItem>
                title="Resumen Mensual de Temporada"
                subtitle="Evolución mensual de saldos de Depósito y Propio durante la temporada."
                columns={monthlySummaryColumns}
                rows={seasonSummary.monthly}
                emptyMessage="Sin resumen mensual disponible para la temporada."
                borderedGrid
                compact
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 print:grid-cols-3 print:gap-2 print:mt-2">
            <ReportSummaryCard
              title="Total Recibido Temporada"
              value={`${numberFormatter.format(seasonSummary.totals.receivedKg)} kg`}
            />
            <ReportSummaryCard
              title="Total Comprado Temporada"
              value={`${numberFormatter.format(seasonSummary.totals.purchasedKg)} kg`}
              hint="Solo liquidaciones completadas (fecha liquidación)"
            />
            <ReportSummaryCard
              title="Saldo Final Temporada"
              value={`${numberFormatter.format(seasonSummary.totals.closingBalance.total)} kg`}
              hint={`Depósito: ${numberFormatter.format(
                seasonSummary.totals.closingBalance.deposito,
              )} kg · Propio: ${numberFormatter.format(
                seasonSummary.totals.closingBalance.propio,
              )} kg`}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default InventoryBookReport;
