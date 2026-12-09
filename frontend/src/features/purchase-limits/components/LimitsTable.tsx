'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/shared/components/ui/Button/Button';
import IconButton from '@/shared/components/ui/IconButton/IconButton';
import Select from '@/shared/components/ui/Select/Select';
import Switch from '@/shared/components/ui/Switch/Switch';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { formatQuantity, worstMeter } from '../format';
import type { LimitAmounts, LimitRow } from '../types';
import LimitInput from './LimitInput';
import RingMeter from './RingMeter';
import { useLimitDraft } from './useLimitDraft';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';

type Filter = 'all' | 'limited' | 'none' | 'alert' | 'exceeded';
type Sort = 1 | 2 | 3;

const PAGE_SIZE = 25;
const hasLimit = (row: LimitRow) => Boolean(row.kg || row.clp);
const usage = (row: LimitRow) => worstMeter(row)?.percent ?? -1;

interface Props {
  rows: LimitRow[] | null;
  isAdmin: boolean;
  onSave: (row: LimitRow, amounts: LimitAmounts) => Promise<void>;
  onRemove: (row: LimitRow) => Promise<void>;
}

export default function LimitsTable({ rows, isAdmin, onSave, onRemove }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>(1);
  const [showHistoric, setShowHistoric] = useState(false);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);

  const counts = useMemo(() => {
    const all = rows ?? [];
    const level = (row: LimitRow) => worstMeter(row)?.level;
    return {
      all: all.length,
      limited: all.filter(hasLimit).length,
      none: all.filter((row) => !hasLimit(row)).length,
      alert: all.filter((row) => ['warning', 'danger', 'exceeded'].includes(level(row) ?? '')).length,
      exceeded: all.filter((row) => level(row) === 'exceeded').length,
    };
  }, [rows]);

  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matches = (row: LimitRow) => {
      const level = worstMeter(row)?.level;
      if (filter === 'limited' && !hasLimit(row)) return false;
      if (filter === 'none' && hasLimit(row)) return false;
      if (filter === 'alert' && !['warning', 'danger', 'exceeded'].includes(level ?? '')) return false;
      if (filter === 'exceeded' && level !== 'exceeded') return false;
      return !term || `${row.name} ${row.rut} ${formatChileanRut(row.rut)}`.toLowerCase().includes(term);
    };
    const sorters: Record<Sort, (a: LimitRow, b: LimitRow) => number> = {
      1: (a, b) => a.name.localeCompare(b.name, 'es'),
      2: (a, b) => usage(b) - usage(a),
      3: (a, b) => b.usedKg - a.usedKg,
    };
    return (rows ?? []).filter(matches).sort(sorters[sort]);
  }, [rows, search, filter, sort]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pages - 1);
  const shown = visible.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const chips: [Filter, string][] = [
    ['all', 'Todos'],
    ['limited', 'Con límite'],
    ['none', 'Sin límite'],
    ['alert', 'En alerta'],
    ['exceeded', 'Excedidos'],
  ];
  const reset = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setPage(0);
    setEditing(null);
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white">
      <div className="flex flex-wrap items-center gap-4 border-b border-gray-200 p-4">
        <div className="min-w-64 flex-1">
          <TextField
            label="Buscar productor o RUT"
            value={search}
            onChange={(event) => reset(setSearch)(event.target.value)}
            startIcon="search"
          />
        </div>
        <div className="w-52">
          <Select
            label="Ordenar por"
            options={[
              { id: 1, label: 'Nombre' },
              { id: 2, label: 'Mayor uso del límite' },
              { id: 3, label: 'Más kilos entregados' },
            ]}
            value={sort}
            onChange={(value) => value !== null && reset(setSort)(Number(value) as Sort)}
          />
        </div>
        <Switch label="Mostrar histórico" labelPosition="right" checked={showHistoric} onChange={setShowHistoric} />
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-100 px-4 py-3" role="group" aria-label="Filtrar por estado">
        {chips.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => reset(setFilter)(id)}
            className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors ${
              filter === id
                ? 'border-primary bg-primary/10 font-semibold text-primary'
                : 'border-gray-300 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {label} <span className="tabular-nums text-gray-400">{counts[id]}</span>
          </button>
        ))}
      </div>

      {!rows ? (
        <p className="p-8 text-center text-sm text-gray-500">Cargando productores…</p>
      ) : visible.length === 0 ? (
        <p className="p-8 text-center text-sm text-gray-500">No hay productores que coincidan con el filtro.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-200 bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
              <tr>
                <th className="px-4 py-3">Productor / RUT</th>
                <th className="px-3 py-3 text-right">Límite kilos</th>
                <th className="px-3 py-3 text-right">Límite pesos (sin IVA)</th>
                <th className="px-4 py-3">Progreso</th>
                <th
                  className="px-3 py-3 text-right"
                  title="Recepciones analizadas o liquidadas de esta temporada, sin IVA"
                >
                  Comprado
                </th>
                {showHistoric && <th className="px-3 py-3 text-right">Histórico</th>}
                {isAdmin && <th className="px-4 py-3 text-right">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <ProducerRow
                  key={`${row.producerId}-${row.kg?.limit}-${row.clp?.limit}`}
                  row={row}
                  isAdmin={isAdmin}
                  showHistoric={showHistoric}
                  editing={editing === row.producerId}
                  onEdit={() => setEditing(row.producerId)}
                  onCancel={() => setEditing(null)}
                  onSave={async (amounts) => {
                    await onSave(row, amounts);
                    setEditing(null);
                  }}
                  onRemove={() => onRemove(row)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows && visible.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          <span>
            Mostrando {safePage * PAGE_SIZE + 1}–{safePage * PAGE_SIZE + shown.length} de {visible.length} productores
          </span>
          <span className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outlined" disabled={safePage === 0} onClick={() => setPage(safePage - 1)}>
              Anterior
            </Button>
            <span>
              Página {safePage + 1} de {pages}
            </span>
            <Button type="button" size="sm" variant="outlined" disabled={safePage >= pages - 1} onClick={() => setPage(safePage + 1)}>
              Siguiente
            </Button>
          </span>
        </div>
      )}
    </section>
  );
}

interface RowProps {
  row: LimitRow;
  isAdmin: boolean;
  showHistoric: boolean;
  editing: boolean;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (amounts: LimitAmounts) => Promise<void>;
  onRemove: () => Promise<void>;
}

function ProducerRow({ row, isAdmin, showHistoric, editing, onEdit, onCancel, onSave, onRemove }: RowProps) {
  const draft = useLimitDraft(row);
  const [busy, setBusy] = useState(false);

  const run = async (change: () => Promise<void>) => {
    setBusy(true);
    await change();
    setBusy(false);
  };
  const save = () => {
    if (!draft.changed) return onCancel();
    if (!busy) void run(() => onSave(draft.amounts));
  };
  const cancel = () => {
    draft.reset();
    onCancel();
  };
  const exceeded = worstMeter(row)?.level === 'exceeded';

  const limit = (kind: 'kg' | 'clp') => {
    const meter = row[kind];
    if (editing) {
      return (
        <div className="ml-auto w-40">
          <LimitInput
            compact
            label={kind === 'kg' ? 'Kilos' : 'Pesos'}
            digits={kind === 'kg' ? draft.kgDigits : draft.clpDigits}
            onChange={kind === 'kg' ? draft.setKg : draft.setClp}
            disabled={busy}
            data-test-id={`row-${kind}-${row.producerId}`}
          />
        </div>
      );
    }
    return meter ? (
      <span className="tabular-nums">{formatQuantity(meter.limit, kind)}</span>
    ) : (
      <span className="text-gray-400">Sin límite</span>
    );
  };

  return (
    <tr
      className={`border-b border-gray-100 ${editing ? 'bg-primary/5' : exceeded ? 'bg-red-50/40' : 'hover:bg-gray-50'}`}
      onKeyDown={(event) => {
        if (!editing) return;
        if (event.key === 'Enter') save();
        if (event.key === 'Escape') cancel();
      }}
    >
      <td className="px-4 py-3">
        <span className="block font-medium">{row.name}</span>
        <span className="text-xs text-gray-500">{formatChileanRut(row.rut)}</span>
      </td>
      <td className="px-3 py-3 text-right">{limit('kg')}</td>
      <td className="px-3 py-3 text-right">{limit('clp')}</td>
      <td className="px-4 py-3">
        {hasLimit(row) ? (
          <span className="flex items-center gap-5">
            <RingMeter meter={row.kg} kind="kg" />
            <RingMeter meter={row.clp} kind="clp" />
          </span>
        ) : (
          <span className="text-gray-400">Sin asignar</span>
        )}
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
        <span className="block">{formatQuantity(row.usedKg, 'kg')}</span>
        <span className="block text-gray-500">{formatQuantity(row.usedAmount, 'clp')}</span>
      </td>
      {showHistoric && (
        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
          <span className="block">{formatQuantity(row.historicKg, 'kg')}</span>
          <span className="block text-gray-500">{formatQuantity(row.historicAmount, 'clp')}</span>
        </td>
      )}
      {isAdmin && (
        <td className="px-4 py-3">
          <div className="flex items-center justify-end gap-1">
            {editing ? (
              <>
                <Button type="button" size="sm" loading={busy} onClick={save} disabled={!draft.changed}>
                  Guardar
                </Button>
                <Button type="button" size="sm" variant="text" disabled={busy} onClick={cancel}>
                  Cancelar
                </Button>
              </>
            ) : (
              <>
                <IconButton icon="edit" variant="text" size="sm" onClick={onEdit} ariaLabel={`Editar límites de ${row.name}`} />
                {hasLimit(row) && (
                  <IconButton
                    icon="delete"
                    variant="text"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`¿Quitar los límites de ${row.name}?`)) void run(onRemove);
                    }}
                    ariaLabel={`Quitar límites de ${row.name}`}
                  />
                )}
              </>
            )}
          </div>
        </td>
      )}
    </tr>
  );
}
