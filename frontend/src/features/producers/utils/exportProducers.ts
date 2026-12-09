import { LEVEL_LABEL } from '@/features/purchase-limits/components/RingMeter';
import { worstMeter } from '@/features/purchase-limits/format';
import type { PanelRow } from '../components/panel/panelRows';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

const isoToday = () => {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

/** Genera y descarga un .xlsx con los productores del listado. */
export async function exportProducers(rows: PanelRow[], seasonLabel: string) {
  const ExcelJS = (await import('exceljs')).default;
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Productores', { views: [{ state: 'frozen', ySplit: 1 }] });

  sheet.columns = [
    { header: 'Productor', key: 'name', width: 40 },
    { header: 'RUT', key: 'rut', width: 14 },
    { header: 'Ciudad', key: 'city', width: 18 },
    { header: 'Contacto', key: 'contact', width: 24 },
    { header: 'Teléfono', key: 'phone', width: 16 },
    { header: 'Correo', key: 'email', width: 30 },
    { header: 'Estado', key: 'state', width: 11 },
    { header: 'Temporada', key: 'season', width: 18 },
    { header: 'Entregado (kg)', key: 'kg', width: 16, style: { numFmt: '#,##0' } },
    { header: 'Entregado ($ sin IVA)', key: 'clp', width: 21, style: { numFmt: '$#,##0' } },
    { header: 'Límite kilos (kg)', key: 'kgLimit', width: 18, style: { numFmt: '#,##0' } },
    { header: 'Uso kilos', key: 'kgPct', width: 11, style: { numFmt: '0%' } },
    { header: 'Límite pesos ($ sin IVA)', key: 'clpLimit', width: 23, style: { numFmt: '$#,##0' } },
    { header: 'Uso pesos', key: 'clpPct', width: 11, style: { numFmt: '0%' } },
    { header: 'Nivel', key: 'level', width: 18 },
  ];

  for (const { producer, limit } of rows) {
    const worst = limit ? worstMeter(limit) : null;
    sheet.addRow({
      name: producer.name,
      rut: formatChileanRut(producer.rut),
      city: producer.city,
      contact: producer.contactPerson,
      phone: producer.phone,
      email: producer.email,
      state: producer.isActive ? 'Activo' : 'Inactivo',
      season: seasonLabel,
      kg: limit?.usedKg ?? 0,
      clp: limit?.usedAmount ?? 0,
      kgLimit: limit?.kg?.limit ?? null,
      kgPct: limit?.kg ? limit.kg.percent / 100 : null,
      clpLimit: limit?.clp?.limit ?? null,
      clpPct: limit?.clp ? limit.clp.percent / 100 : null,
      level: worst ? LEVEL_LABEL[worst.level] : '',
    });
  }

  sheet.autoFilter = { from: 'A1', to: `O${rows.length + 1}` };
  sheet.getRow(1).font = { bold: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `productores_${isoToday()}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
}
