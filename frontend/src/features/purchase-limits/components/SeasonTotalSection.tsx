'use client';

import { useEffect, useState } from 'react';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Select from '@/shared/components/ui/Select/Select';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { fetchSeasonTotal, saveSeasonTotal, suggestSeasonTotal } from '../actions/limits.action';
import { notifyLimitsChanged } from '../events';
import { formatQuantity } from '../format';
import type { SeasonTotal } from '../types';
import LimitInput from './LimitInput';
import MeterLines from './MeterLines';
import type { SeasonChoice } from './PurchaseLimitsPage';

interface Props {
  seasonId: number;
  /** Temporadas que pueden servir de base para sugerir (todas menos la actual). */
  baseSeasons: SeasonChoice[];
  isAdmin: boolean;
  /** Cambia cuando otro cambio de límites puede haber movido lo asignado. */
  version: number;
  /** Se llama tras guardar o quitar el total, para que la pantalla vuelva a leer. */
  onSaved?: () => void;
}

const toDigits = (value: number | undefined) => (value ? String(Math.round(value)) : '');
const amount = (digits: string) => (Number(digits) > 0 ? Number(digits) : null);

/** Tope de compra de toda la temporada, en kilos y en pesos, independiente de los límites por productor. */
export default function SeasonTotalSection({ seasonId, baseSeasons, isAdmin, version, onSaved }: Props) {
  const [total, setTotal] = useState<SeasonTotal | null>(null);
  const [kgDigits, setKgDigits] = useState('');
  const [clpDigits, setClpDigits] = useState('');
  const [baseId, setBaseId] = useState<number | null>(null);
  const [adjustText, setAdjustText] = useState('-10');
  const [note, setNote] = useState<{ error: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetchSeasonTotal(seasonId).then((response) => {
      if (cancelled) return;
      if (!response.success) {
        setNote({ error: true, text: response.error });
        return;
      }
      setTotal(response.data);
      setKgDigits(toDigits(response.data.kg?.limit));
      setClpDigits(toDigits(response.data.clp?.limit));
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, version]);

  const current = total?.seasonId === seasonId ? total : null;
  const savedKg = current?.kg ? String(Math.round(current.kg.limit)) : '';
  const savedClp = current?.clp ? String(Math.round(current.clp.limit)) : '';
  const changed = kgDigits !== savedKg || clpDigits !== savedClp;

  const save = async (kg: string, clp: string, done: string) => {
    setBusy(true);
    setNote(null);
    const response = await saveSeasonTotal(seasonId, { totalLimitKg: amount(kg), totalLimitClp: amount(clp) });
    setBusy(false);
    if (!response.success) {
      setNote({ error: true, text: response.error });
      return;
    }
    setTotal(response.data);
    setKgDigits(toDigits(response.data.kg?.limit));
    setClpDigits(toDigits(response.data.clp?.limit));
    setNote({ error: false, text: done });
    notifyLimitsChanged();
    onSaved?.();
  };

  const suggest = async () => {
    const adjust = Number(adjustText);
    if (!baseId) return setNote({ error: true, text: 'Elige la temporada base' });
    if (adjustText.trim() === '' || !Number.isFinite(adjust) || adjust < -90 || adjust > 500) {
      return setNote({ error: true, text: 'El ajuste debe estar entre -90% y 500%' });
    }
    setBusy(true);
    setNote(null);
    const response = await suggestSeasonTotal(seasonId, baseId, adjust);
    setBusy(false);
    if (!response.success) return setNote({ error: true, text: response.error });
    if (response.data.suggestedKg === null) {
      return setNote({ error: true, text: 'La temporada base no tiene compras para sugerir' });
    }
    setKgDigits(toDigits(response.data.suggestedKg ?? undefined));
    setClpDigits(toDigits(response.data.suggestedClp ?? undefined));
    setNote({ error: false, text: 'Sugerencia cargada. Revísala y pulsa Guardar total.' });
  };

  const overAssignedKg = current?.kg && current.assignedKg > current.kg.limit;
  const overAssignedClp = current?.clp && current.assignedClp > current.clp.limit;

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-4">
      <div>
        <h3 className="font-semibold">Límite total de la temporada</h3>
        <p className="text-xs text-gray-500">
          Tope de toda la compra, aparte de los límites por productor. Al superarlo se avisa, no se bloquea.
        </p>
      </div>

      {current && <MeterLines kg={current.kg} clp={current.clp} />}
      {current && (
        <p className="text-xs text-gray-600">
          Asignado a productores: {formatQuantity(current.assignedKg, 'kg')} · {formatQuantity(current.assignedClp, 'clp')}
        </p>
      )}
      {(overAssignedKg || overAssignedClp) && (
        <Alert variant="warning">
          La suma de los límites por productor supera el total de la temporada. Es solo un aviso.
        </Alert>
      )}

      {isAdmin && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-56">
              <LimitInput label="Total en kilos" digits={kgDigits} onChange={setKgDigits} />
            </div>
            <div className="w-56">
              <LimitInput label="Total en pesos (sin IVA)" digits={clpDigits} onChange={setClpDigits} />
            </div>
            <Button type="button" disabled={!changed} loading={busy} onClick={() => void save(kgDigits, clpDigits, 'Total guardado')}>
              Guardar total
            </Button>
            {(current?.kg || current?.clp) && (
              <Button type="button" variant="outlined" disabled={busy} onClick={() => void save('', '', 'Total quitado')}>
                Quitar total
              </Button>
            )}
          </div>

          {baseSeasons.length > 0 && (
            <div className="flex flex-wrap items-end gap-4 border-t border-gray-100 pt-4">
              <div className="w-64">
                <Select
                  label="Sugerir desde la temporada"
                  options={baseSeasons.map((season) => ({ id: season.id, label: season.name }))}
                  value={baseId}
                  onChange={(value) => setBaseId(value === null ? null : Number(value))}
                />
              </div>
              <div className="w-36">
                <TextField
                  label="Ajuste (%)"
                  value={adjustText}
                  inputMode="decimal"
                  onChange={(event) => setAdjustText(event.target.value.replace(/[^0-9.-]/g, '').slice(0, 6))}
                />
              </div>
              <Button type="button" variant="outlined" disabled={busy} onClick={() => void suggest()}>
                Sugerir total
              </Button>
              <p className="basis-full text-xs text-gray-500">
                Toma lo comprado en la base y le suma o resta el porcentaje. Por ejemplo -10 sugiere un 10% menos.
              </p>
            </div>
          )}
        </>
      )}
      {note && <Alert variant={note.error ? 'error' : 'success'}>{note.text}</Alert>}
    </section>
  );
}
