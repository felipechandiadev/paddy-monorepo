import { Ref } from 'react';
import { formatPercent, formatQuantity, remainingText, worstMeter } from '../format';
import type { StatusRow } from '../types';
import { LEVEL_LABEL } from './RingMeter';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

interface Props {
  ref: Ref<HTMLDivElement>;
  seasonLabel: string;
  filtersLabel: string;
  rows: StatusRow[];
}

/** Hoja impresa: encabezado, fecha y un renglón por productor con su uso de límite. */
export default function LimitsPrint({ ref, seasonLabel, filtersLabel, rows }: Props) {
  return (
    <div ref={ref} className="text-xs text-black">
      <h1 className="text-lg font-bold">Paddy AyG · Límites de compra</h1>
      <p>
        {seasonLabel} · Impreso el {new Date().toLocaleString('es-CL')}
      </p>
      {filtersLabel && <p>{filtersLabel}</p>}
      <table className="mt-3 w-full text-left">
        <thead className="border-b-2 border-black">
          <tr>
            <th className="py-1">Productor</th>
            <th className="py-1 text-right">Kilos</th>
            <th className="py-1 text-right">Pesos (sin IVA)</th>
            <th className="py-1 text-right">Uso</th>
            <th className="py-1 text-right">Disponible / exceso</th>
            <th className="py-1 pl-2">Nivel</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const worst = worstMeter(row);
            return (
              <tr key={row.producerId} className="break-inside-avoid border-b border-gray-300 align-top">
                <td className="py-1 pr-2">
                  {row.name}
                  <br />
                  <span className="text-gray-600">{formatChileanRut(row.rut)}</span>
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">
                  {row.kg ? `${formatQuantity(row.kg.value, 'kg')} de ${formatQuantity(row.kg.limit, 'kg')}` : '—'}
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">
                  {row.clp ? `${formatQuantity(row.clp.value, 'clp')} de ${formatQuantity(row.clp.limit, 'clp')}` : '—'}
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">
                  {row.kg ? formatPercent(row.kg.percent) : '—'} · {row.clp ? formatPercent(row.clp.percent) : '—'}
                </td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">{worst && remainingText(worst, worst.kind)}</td>
                <td className="whitespace-nowrap py-1 pl-2">{worst && LEVEL_LABEL[worst.level]}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-3 border-t-2 border-black pt-1 text-sm font-bold">{rows.length} productores con límite</p>
    </div>
  );
}
