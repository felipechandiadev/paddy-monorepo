import { LEVEL_LABEL } from '../components/RingMeter';
import { worstMeter } from '../format';
import type { Meter, StatusRow } from '../types';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

const isoToday = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** Cuánto queda (positivo) o cuánto se excede (negativo) del límite. */
const remaining = (meter: Meter | null) => (meter ? meter.limit - meter.value : null);

/** Genera y descarga un .xlsx con los límites de compra de la temporada. */
export async function exportLimits(rows: StatusRow[], seasonLabel: string) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Límites de compra', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const kgFormat = '#,##0';
  const clpFormat = '$#,##0';
  sheet.columns = [
    { header: 'Productor', key: 'name', width: 40 },
    { header: 'RUT', key: 'rut', width: 14 },
    { header: 'Temporada', key: 'season', width: 18 },
    { header: 'Límite kilos (kg)', key: 'kgLimit', width: 18, style: { numFmt: kgFormat } },
    { header: 'Comprado (kg)', key: 'kgUsed', width: 16, style: { numFmt: kgFormat } },
    { header: 'Uso kilos', key: 'kgPct', width: 11, style: { numFmt: '0%' } },
    { header: 'Disponible / exceso (kg)', key: 'kgLeft', width: 24, style: { numFmt: kgFormat } },
    { header: 'Límite pesos ($ sin IVA)', key: 'clpLimit', width: 23, style: { numFmt: clpFormat } },
    { header: 'Comprado ($ sin IVA)', key: 'clpUsed', width: 20, style: { numFmt: clpFormat } },
    { header: 'Uso pesos', key: 'clpPct', width: 11, style: { numFmt: '0%' } },
    { header: 'Disponible / exceso ($)', key: 'clpLeft', width: 23, style: { numFmt: clpFormat } },
    { header: 'Nivel', key: 'level', width: 18 },
  ];

  for (const row of rows) {
    const worst = worstMeter(row);
    sheet.addRow({
      name: row.name,
      rut: formatChileanRut(row.rut),
      season: seasonLabel,
      kgLimit: row.kg?.limit ?? null,
      kgUsed: row.usedKg,
      kgPct: row.kg ? row.kg.percent / 100 : null,
      kgLeft: remaining(row.kg),
      clpLimit: row.clp?.limit ?? null,
      clpUsed: row.usedAmount,
      clpPct: row.clp ? row.clp.percent / 100 : null,
      clpLeft: remaining(row.clp),
      level: worst ? LEVEL_LABEL[worst.level] : '',
    });
  }

  sheet.autoFilter = { from: 'A1', to: `L${rows.length + 1}` };
  sheet.getRow(1).font = { bold: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `limites_de_compra_${isoToday()}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
