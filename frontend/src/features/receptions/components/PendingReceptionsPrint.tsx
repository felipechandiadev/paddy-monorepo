import { Ref } from 'react';
import type { ReceptionListItem } from '../types/receptions.types';
import {
  amountOf,
  formatDay,
  formatKg,
  formatMoney,
  isoDay,
  sumAmount,
  sumKg,
} from '../utils/pendingReceptions';

interface Props {
  ref: Ref<HTMLDivElement>;
  seasonLabel: string;
  filtersLabel: string;
  rows: ReceptionListItem[];
  groups: { producer: string; items: ReceptionListItem[]; kg: number }[] | null;
  /** Igual que en pantalla: solo los productores expandidos muestran sus recepciones. */
  expanded: ReadonlySet<string>;
}

/** Hoja impresa: encabezado, fecha, filtros, listado y totales. */
export default function PendingReceptionsPrint({
  ref,
  seasonLabel,
  filtersLabel,
  rows,
  groups,
  expanded,
}: Props) {
  const renderRow = (row: ReceptionListItem) => {
    const day = isoDay(row);
    return (
      <tr key={row.id} className="break-inside-avoid border-b border-gray-300">
        <td className="py-1 pr-2">{row.id}</td>
        <td className="whitespace-nowrap py-1 pr-2">{formatDay(day)}</td>
        <td className="py-1 pr-2">{row.producer}</td>
        <td className="py-1 pr-2 text-right">{formatKg(row.paddyNeto)}</td>
        <td className="whitespace-nowrap py-1 pr-2 text-right">{formatMoney(amountOf(row))}</td>
      </tr>
    );
  };

  return (
    <div ref={ref} className="text-xs text-black">
      <h1 className="text-lg font-bold">Paddy AyG · Recepciones por liquidar</h1>
      <p>
        {seasonLabel} · Impreso el {new Date().toLocaleString('es-CL')}
      </p>
      {filtersLabel && <p>{filtersLabel}</p>}
      <table className="mt-3 w-full text-left">
        <thead className="border-b-2 border-black">
          <tr>
            <th className="py-1">N°</th>
            <th className="py-1">Fecha</th>
            <th className="py-1">Productor</th>
            <th className="py-1 text-right">Paddy neto (kg)</th>
            <th className="py-1 text-right">Monto</th>
          </tr>
        </thead>
        {groups ? (
          groups.map((group) => (
            <tbody key={group.producer}>
              <tr className="break-inside-avoid border-b border-gray-400 font-bold">
                <td colSpan={3} className="py-1">
                  {group.producer} · {group.items.length}
                </td>
                <td className="py-1 pr-2 text-right">{formatKg(group.kg)}</td>
                <td className="whitespace-nowrap py-1 pr-2 text-right">
                  {formatMoney(sumAmount(group.items))}
                </td>
              </tr>
              {expanded.has(group.producer) && group.items.map(renderRow)}
            </tbody>
          ))
        ) : (
          <tbody>{rows.map(renderRow)}</tbody>
        )}
      </table>
      <p className="mt-3 border-t-2 border-black pt-1 text-sm font-bold">
        Total: {formatKg(rows.length)} recepciones · {formatKg(sumKg(rows))} kg ·{' '}
        {formatMoney(sumAmount(rows))} (sin IVA)
      </p>
    </div>
  );
}
