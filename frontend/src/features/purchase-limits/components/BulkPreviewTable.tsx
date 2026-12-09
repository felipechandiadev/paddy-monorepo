'use client';

import { useMemo, useState } from 'react';
import Switch from '@/shared/components/ui/Switch/Switch';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { formatQuantity } from '../format';
import type { BulkFlag, BulkRow } from '../types';
import LimitInput from './LimitInput';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

export interface PreviewEdit {
  /** Kilos escritos a mano; sustituyen al calculado. */
  kgDigits?: string;
  excluded?: boolean;
}

const FLAG_TEXT: Record<BulkFlag, string> = {
  noHistory: 'Sin historial',
  min: 'Subió al mínimo',
  max: 'Bajó al máximo',
  drop: 'Baja más de 30%',
};

const ACTION_TEXT = {
  create: 'Nuevo',
  replace: 'Reemplaza',
  keep: 'Se mantiene el actual',
  skip: 'Sin límite',
} as const;

/** Kilos que se guardarían para la fila, con la edición manual si la hay. */
export function effectiveKg(row: BulkRow, edit?: PreviewEdit): number | null {
  if (row.action !== 'create' && row.action !== 'replace') return null;
  if (edit?.excluded) return null;
  if (edit?.kgDigits !== undefined) return Number(edit.kgDigits) > 0 ? Number(edit.kgDigits) : null;
  return row.kgAmount;
}

interface Props {
  rows: BulkRow[];
  edits: Record<number, PreviewEdit>;
  referencePrice: number | null;
  onEdit: (producerId: number, edit: PreviewEdit) => void;
}

/** Lista de productores con el límite calculado. Se puede editar o excluir fila por fila. */
export default function BulkPreviewTable({ rows, edits, referencePrice, onEdit }: Props) {
  const [search, setSearch] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows
      .filter((row) => !onlyAlerts || row.flags.length > 0)
      .filter((row) => !term || `${row.name} ${row.rut}`.toLowerCase().includes(term))
      .sort((a, b) => b.baseKg - a.baseKg);
  }, [rows, search, onlyAlerts]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-6">
        <div className="min-w-64 flex-1">
          <TextField
            label="Buscar productor o RUT"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            startIcon="search"
          />
        </div>
        <Switch
          label="Solo con alertas"
          labelPosition="right"
          checked={onlyAlerts}
          onChange={setOnlyAlerts}
        />
      </div>

      <div className="max-h-[42vh] overflow-auto rounded-lg border border-gray-200">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-20 bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Productor</th>
              <th className="px-3 py-2 text-right">Base</th>
              <th className="px-3 py-2 text-right">Factor</th>
              <th className="px-3 py-2">Límite en kilos</th>
              <th className="px-3 py-2 text-right">Límite en pesos</th>
              <th className="px-3 py-2">Actual</th>
              <th className="px-3 py-2">Estado</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => {
              const edit = edits[row.producerId];
              const kg = effectiveKg(row, edit);
              const editable = row.action === 'create' || row.action === 'replace';
              const digits = edit?.kgDigits ?? (row.kgAmount ? String(row.kgAmount) : '');
              return (
                <tr
                  key={row.producerId}
                  className={`border-t border-gray-100 ${edit?.excluded || !editable ? 'text-gray-400' : ''}`}
                >
                  <td className="px-3 py-2">
                    <span className="block font-medium">{row.name}</span>
                    <span className="text-xs">{formatChileanRut(row.rut)}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {row.baseKg > 0 ? formatQuantity(row.baseKg, 'kg') : '—'}
                  </td>
                  <td className="px-3 py-2 text-right">{row.factorPct ? `${row.factorPct}%` : '—'}</td>
                  <td className="px-3 py-2">
                    {editable ? (
                      <div className="w-40">
                        <LimitInput
                          compact
                          label="Kilos"
                          digits={digits}
                          disabled={edit?.excluded}
                          onChange={(value) => onEdit(row.producerId, { ...edit, kgDigits: value })}
                        />
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    {kg !== null && referencePrice !== null
                      ? formatQuantity(Math.round(kg * referencePrice), 'clp')
                      : '—'}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">
                    {row.existingKg || row.existingClp ? (
                      <>
                        <span className="block">{row.existingKg ? formatQuantity(row.existingKg, 'kg') : '—'}</span>
                        <span className="block">{row.existingClp ? formatQuantity(row.existingClp, 'clp') : '—'}</span>
                      </>
                    ) : (
                      'Sin límite'
                    )}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    <span className="block">{ACTION_TEXT[row.action]}</span>
                    {row.flags.map((flag) => (
                      <span key={flag} className="block text-amber-700">
                        {FLAG_TEXT[flag]}
                      </span>
                    ))}
                    {editable && (
                      <label className="mt-1 flex items-center gap-1 text-gray-600">
                        <input
                          type="checkbox"
                          checked={!!edit?.excluded}
                          onChange={(event) => onEdit(row.producerId, { ...edit, excluded: event.target.checked })}
                        />
                        Excluir
                      </label>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                  No hay productores para mostrar.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
