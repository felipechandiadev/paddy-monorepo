import type { ReceptionListItem } from '../types/receptions.types';
import { amountOf, formatDay, isoDay, sumAmount, sumKg } from './pendingReceptions';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

/** Genera y descarga un .xlsx con las recepciones recibidas. */
export async function exportPendingReceptions(rows: ReceptionListItem[], seasonLabel: string) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Por liquidar', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { header: 'N°', key: 'id', width: 8 },
    { header: 'Fecha', key: 'date', width: 12 },
    { header: 'Productor', key: 'producer', width: 40 },
    { header: 'RUT', key: 'rut', width: 14 },
    { header: 'Temporada', key: 'season', width: 18 },
    { header: 'Tipo de arroz', key: 'riceType', width: 18 },
    { header: 'Guía', key: 'guide', width: 12 },
    { header: 'Patente', key: 'plate', width: 12 },
    { header: 'Peso neto (kg)', key: 'net', width: 16, style: { numFmt: '#,##0' } },
    { header: 'Paddy neto (kg)', key: 'paddy', width: 17, style: { numFmt: '#,##0' } },
    { header: 'Precio ($/kg)', key: 'price', width: 15, style: { numFmt: '$#,##0' } },
    { header: 'Monto sin IVA ($)', key: 'amount', width: 19, style: { numFmt: '$#,##0' } },
  ];

  for (const row of rows) {
    const day = isoDay(row);
    sheet.addRow({
      id: row.id,
      date: formatDay(day),
      producer: row.producer,
      rut: formatChileanRut(row.rut),
      season: row.season || seasonLabel,
      riceType: row.riceType,
      guide: row.guide,
      plate: row.licensePlate,
      net: row.netWeight,
      paddy: row.paddyNeto,
      price: row.price,
      amount: amountOf(row),
    });
  }

  sheet.autoFilter = { from: 'A1', to: `L${rows.length + 1}` };
  sheet.addRow({}); // separa el total del rango filtrable
  const totals = sheet.addRow({
    producer: `Total: ${rows.length} recepciones`,
    net: rows.reduce((total, row) => total + (row.netWeight || 0), 0),
    paddy: sumKg(rows),
    amount: sumAmount(rows),
  });
  totals.font = { bold: true };
  sheet.getRow(1).font = { bold: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `recepciones_por_liquidar_${isoToday()}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}

function isoToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
