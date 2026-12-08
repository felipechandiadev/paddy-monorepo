import React from 'react';
import { InventoryBookBalance } from '../../types/reports.types';
import styles from './InventoryBookMonthSummaryTable.module.css';

interface InventoryBookMonthSummaryTableProps {
  title?: string;
  previousBalance: InventoryBookBalance;
  receivedKg: number;
  purchasedKg: number;
  closingBalance: InventoryBookBalance;
  formatKg: (value: number) => string;
}

interface SummaryRow {
  label: string;
  total: number | null;
  propio: number | null;
  deposito: number | null;
  emphasized?: boolean;
}

function InventoryBookMonthSummaryTable({
  title = 'Resumen del Mes',
  previousBalance,
  receivedKg,
  purchasedKg,
  closingBalance,
  formatKg,
}: InventoryBookMonthSummaryTableProps) {
  const rows: SummaryRow[] = [
    {
      label: 'SALDO ANTERIOR',
      total: previousBalance.total,
      propio: previousBalance.propio,
      deposito: previousBalance.deposito,
    },
    {
      label: 'KILOS RECIBIDOS',
      total: receivedKg,
      propio: 0,
      deposito: receivedKg,
    },
    {
      label: 'COMPRAS',
      total: null,
      propio: purchasedKg,
      deposito: purchasedKg,
    },
    {
      label: 'EXISTENCIAS MES',
      total: closingBalance.total,
      propio: closingBalance.propio,
      deposito: closingBalance.deposito,
      emphasized: true,
    },
  ];

  const formatCell = (value: number | null): string => {
    if (value === null) {
      return '';
    }

    return formatKg(value);
  };

  return (
    <section className={styles.wrapper}>
      <h3 className={styles.title}>{title}</h3>
      <div className={styles.tableScroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.labelHeader} scope="col" />
              <th className={styles.numericHeader} scope="col">
                TOTAL
              </th>
              <th className={styles.numericHeader} scope="col">
                PROPIO
              </th>
              <th className={styles.numericHeader} scope="col">
                DEPOSITO
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.label}
                className={row.emphasized ? styles.rowEmphasized : undefined}
              >
                <th className={styles.rowLabel} scope="row">
                  {row.label}
                </th>
                <td className={styles.numericCell}>{formatCell(row.total)}</td>
                <td className={styles.numericCell}>{formatCell(row.propio)}</td>
                <td className={styles.numericCell}>{formatCell(row.deposito)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default InventoryBookMonthSummaryTable;
