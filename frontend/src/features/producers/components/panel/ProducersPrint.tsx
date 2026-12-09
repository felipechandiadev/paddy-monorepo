import { Ref } from 'react';
import { formatPercent, formatQuantity } from '@/features/purchase-limits/format';
import type { PanelRow } from './panelRows';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

interface Props {
  ref: Ref<HTMLDivElement>;
  seasonLabel: string;
  filtersLabel: string;
  rows: PanelRow[];
}

/** Hoja impresa: encabezado, fecha, filtros y un renglón por productor. */
export default function ProducersPrint({ ref, seasonLabel, filtersLabel, rows }: Props) {
  return (
    <div ref={ref} className="text-xs text-black">
      <h1 className="text-lg font-bold">Paddy AyG · Productores</h1>
      <p>
        {seasonLabel} · Impreso el {new Date().toLocaleString('es-CL')}
      </p>
      {filtersLabel && <p>{filtersLabel}</p>}
      <table className="mt-3 w-full text-left">
        <thead className="border-b-2 border-black">
          <tr>
            <th className="py-1">Productor</th>
            <th className="py-1">Ciudad</th>
            <th className="py-1">Contacto</th>
            <th className="py-1 text-right">Entregado</th>
            <th className="py-1 text-right">Uso del límite</th>
            <th className="py-1 pl-2">Estado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ producer, limit }) => (
            <tr key={producer.id} className="break-inside-avoid border-b border-gray-300 align-top">
              <td className="py-1 pr-2">
                {producer.name}
                <br />
                <span className="text-gray-600">{formatChileanRut(producer.rut)}</span>
              </td>
              <td className="py-1 pr-2">{producer.city}</td>
              <td className="py-1 pr-2">
                {producer.phone}
                <br />
                <span className="text-gray-600">{producer.email}</span>
              </td>
              <td className="whitespace-nowrap py-1 pr-2 text-right">
                {limit ? formatQuantity(limit.usedKg, 'kg') : '—'}
              </td>
              <td className="whitespace-nowrap py-1 pr-2 text-right">
                {limit?.kg || limit?.clp
                  ? `${limit.kg ? formatPercent(limit.kg.percent) : '—'} · ${limit.clp ? formatPercent(limit.clp.percent) : '—'}`
                  : 'Sin límite'}
              </td>
              <td className="whitespace-nowrap py-1 pl-2">{producer.isActive ? 'Activo' : 'Inactivo'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 border-t-2 border-black pt-1 text-sm font-bold">{rows.length} productores</p>
    </div>
  );
}
