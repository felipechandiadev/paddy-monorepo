'use client';

import { useMemo, useState } from 'react';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Stepper from '@/shared/components/ui/Stepper/Stepper';
import Select from '@/shared/components/ui/Select/Select';
import Switch from '@/shared/components/ui/Switch/Switch';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import { applyBulkLimits, previewBulkLimits } from '../actions/limits.action';
import { formatQuantity } from '../format';
import type { BulkPreview, BulkRule } from '../types';
import BulkPreviewTable, { effectiveKg, type PreviewEdit } from './BulkPreviewTable';
import LimitInput from './LimitInput';
import type { SeasonChoice } from './PurchaseLimitsPage';

interface Props {
  seasonId: number;
  seasonName: string;
  /** Temporadas que pueden servir de base (todas menos la de destino). */
  baseSeasons: SeasonChoice[];
  onClose: () => void;
  onApplied: (applied: number) => void;
}

type Step = 'base' | 'rule' | 'preview';
const STEPS: { id: Step; label: string; description: string }[] = [
  { id: 'base', label: 'Base', description: 'De dónde parte el cálculo' },
  { id: 'rule', label: 'Regla', description: 'Tramos o ajuste %' },
  { id: 'preview', label: 'Vista previa', description: 'Revisar y confirmar' },
];

interface TierDraft {
  upTo: string;
  factor: string;
}

const DEFAULT_TIERS: TierDraft[] = [
  { upTo: '50000', factor: '120' },
  { upTo: '300000', factor: '105' },
  { upTo: '', factor: '95' },
];

const amount = (digits: string) => (Number(digits) > 0 ? Number(digits) : null);

/** Asistente para asignar límites a todos los productores de una temporada. */
export default function BulkAssignDialog({ seasonId, seasonName, baseSeasons, onClose, onApplied }: Props) {
  const [step, setStep] = useState<Step>('base');
  const [baseType, setBaseType] = useState<'seasons' | 'fixed'>('seasons');
  const [baseIds, setBaseIds] = useState<number[]>(() => {
    const previous = baseSeasons.filter((season) => !season.isActive);
    return previous.length > 0 ? [previous[0].id] : [];
  });
  const [fixedDigits, setFixedDigits] = useState('');
  const [noHistory, setNoHistory] = useState<'skip' | 'default'>('skip');
  const [defaultDigits, setDefaultDigits] = useState('');
  const [tiers, setTiers] = useState<TierDraft[]>(DEFAULT_TIERS);
  const [mode, setMode] = useState<'tiers' | 'adjust'>('tiers');
  const [adjustText, setAdjustText] = useState('-10');
  const [minDigits, setMinDigits] = useState('');
  const [maxDigits, setMaxDigits] = useState('');
  const [roundDigits, setRoundDigits] = useState('100');
  const [priceDigits, setPriceDigits] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);

  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [edits, setEdits] = useState<Record<number, PreviewEdit>>({});
  const [rule, setRule] = useState<BulkRule | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Arma la regla desde los campos, o devuelve el motivo por el que aún no se puede. */
  const buildRule = (): BulkRule | string => {
    if (baseType === 'fixed' && !amount(fixedDigits)) return 'Indica los kilos del monto fijo';
    if (baseType === 'seasons' && baseIds.length === 0) return 'Elige al menos una temporada como base';
    if (noHistory === 'default' && !amount(defaultDigits)) {
      return 'Indica el monto por defecto para quienes no tienen historial';
    }
    const adjustPct = Number(adjustText);
    if (baseType === 'seasons' && mode === 'adjust') {
      if (adjustText.trim() === '' || !Number.isFinite(adjustPct) || adjustPct < -90 || adjustPct > 500) {
        return 'El ajuste debe estar entre -90% y 500%';
      }
    }
    const parsed = tiers.map((tier, index) => ({
      upToKg: index === tiers.length - 1 ? null : amount(tier.upTo),
      factorPct: Number(tier.factor),
    }));
    const usesTiers = baseType === 'seasons' && mode === 'tiers';
    if (usesTiers && parsed.some((tier, index) => index < tiers.length - 1 && tier.upToKg === null)) {
      return 'Cada tramo, menos el último, necesita un tope en kilos';
    }
    if (usesTiers && parsed.some((tier) => !Number.isInteger(tier.factorPct) || tier.factorPct < 1 || tier.factorPct > 1000)) {
      return 'El factor de cada tramo debe estar entre 1% y 1000%';
    }
    const min = amount(minDigits);
    const max = amount(maxDigits);
    if (min !== null && max !== null && min > max) return 'El mínimo no puede ser mayor que el máximo';
    return {
      baseType,
      baseSeasonIds: baseType === 'seasons' ? baseIds : [],
      fixedKg: baseType === 'fixed' ? amount(fixedDigits) : null,
      mode,
      adjustPct: mode === 'adjust' ? adjustPct : 0,
      tiers: usesTiers ? parsed : DEFAULT_TIERS.map((tier, index) => ({ upToKg: index === DEFAULT_TIERS.length - 1 ? null : Number(tier.upTo), factorPct: Number(tier.factor) })),
      minKg: min,
      maxKg: max,
      roundKg: amount(roundDigits) ?? 100,
      referencePrice: amount(priceDigits),
      noHistory,
      defaultKg: noHistory === 'default' ? amount(defaultDigits) : null,
      replaceExisting,
    };
  };

  const goToPreview = async () => {
    const built = buildRule();
    if (typeof built === 'string') {
      setError(built);
      return;
    }
    setError(null);
    setBusy(true);
    const response = await previewBulkLimits(seasonId, built);
    setBusy(false);
    if (!response.success) {
      setError(response.error);
      return;
    }
    setRule(built);
    setPreview(response.data);
    setEdits({});
    setStep('preview');
  };

  const referencePrice = rule?.referencePrice ?? null;

  const summary = useMemo(() => {
    if (!preview) return null;
    const chosen = preview.rows
      .map((row) => ({ row, kg: effectiveKg(row, edits[row.producerId]) }))
      .filter((item): item is { row: (typeof preview.rows)[number]; kg: number } => item.kg !== null);
    const limitKg = chosen.reduce((sum, item) => sum + item.kg, 0);
    const baseKg = chosen.reduce((sum, item) => sum + item.row.baseKg, 0);
    return {
      chosen,
      limitKg,
      baseKg,
      limitClp: referencePrice === null ? null : Math.round(limitKg * referencePrice),
      change: baseKg > 0 ? ((limitKg - baseKg) / baseKg) * 100 : null,
      keep: preview.rows.filter((row) => row.action === 'keep').length,
      skip: preview.rows.filter((row) => row.action === 'skip').length,
      noHistory: preview.rows.filter((row) => row.flags.includes('noHistory')).length,
      drop: preview.rows.filter((row) => row.flags.includes('drop')).length,
    };
  }, [preview, edits, referencePrice]);

  const apply = async () => {
    if (!summary || !rule || summary.chosen.length === 0) return;
    setBusy(true);
    setError(null);
    const response = await applyBulkLimits(
      seasonId,
      rule.replaceExisting,
      summary.chosen.map(({ row, kg }) => ({
        producerId: row.producerId,
        kgAmount: kg,
        clpAmount: referencePrice === null ? null : Math.round(kg * referencePrice),
      })),
    );
    setBusy(false);
    if (!response.success) {
      setError(response.error);
      return;
    }
    onApplied(response.data.applied);
  };

  const updateTier = (index: number, patch: Partial<TierDraft>) =>
    setTiers((current) => current.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)));
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 12);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="asignar-masivo"
        className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-lg bg-white shadow-xl"
      >
        <header className="border-b border-gray-200 px-6 py-4">
          <h3 id="asignar-masivo" className="text-lg font-bold">
            Asignar límites a todos · {seasonName}
          </h3>
          <Stepper
            className="mt-3"
            steps={STEPS}
            current={step}
            onStepClick={busy ? undefined : (id) => setStep(id as Step)}
          />
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {error && <Alert variant="error">{error}</Alert>}

          {step === 'base' && (
            <>
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">¿De dónde parte el cálculo?</legend>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" checked={baseType === 'seasons'} onChange={() => setBaseType('seasons')} />
                  Lo entregado en temporadas anteriores (con varias, se promedian)
                </label>
                {baseType === 'seasons' && (
                  <div className="ml-6 space-y-1">
                    {baseSeasons.length === 0 && (
                      <p className="text-sm text-gray-500">No hay otras temporadas. Usa un monto fijo.</p>
                    )}
                    {baseSeasons.map((season) => (
                      <label key={season.id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={baseIds.includes(season.id)}
                          onChange={(event) =>
                            setBaseIds((current) =>
                              event.target.checked ? [...current, season.id] : current.filter((id) => id !== season.id),
                            )
                          }
                        />
                        {season.name}
                      </label>
                    ))}
                  </div>
                )}
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" checked={baseType === 'fixed'} onChange={() => setBaseType('fixed')} />
                  Un monto fijo igual para todos
                </label>
                {baseType === 'fixed' && (
                  <div className="ml-6 w-56">
                    <LimitInput label="Kilos para cada productor" digits={fixedDigits} onChange={setFixedDigits} />
                  </div>
                )}
              </fieldset>

              {baseType === 'seasons' && (
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-72">
                    <Select
                      label="Productores sin historial en la base"
                      options={[
                        { id: 'skip', label: 'Dejarlos sin límite' },
                        { id: 'default', label: 'Darles un monto por defecto' },
                      ]}
                      value={noHistory}
                      onChange={(value) => setNoHistory(value === 'default' ? 'default' : 'skip')}
                    />
                  </div>
                  {noHistory === 'default' && (
                    <div className="w-56">
                      <LimitInput label="Kilos por defecto" digits={defaultDigits} onChange={setDefaultDigits} />
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {step === 'rule' && (
            <>
              {baseType === 'seasons' && (
                <section className="flex flex-wrap items-center gap-6">
                  <span className="text-sm font-medium">Cómo calcular</span>
                  {(['tiers', 'adjust'] as const).map((option) => (
                    <label key={option} className="flex items-center gap-2 text-sm">
                      <input type="radio" name="bulk-mode" checked={mode === option} onChange={() => setMode(option)} />
                      {option === 'tiers' ? 'Por tramos de volumen' : 'Ajuste simple (±%) sobre la base'}
                    </label>
                  ))}
                </section>
              )}

              {baseType === 'seasons' && mode === 'adjust' ? (
                <section className="space-y-2">
                  <h4 className="text-sm font-medium">Ajuste sobre lo entregado en la base</h4>
                  <p className="text-xs text-gray-500">
                    Todos reciben lo mismo en porcentaje. Por ejemplo -10 deja el límite en 90% de lo entregado; 5 lo deja en 105%.
                  </p>
                  <div className="w-40">
                    <TextField
                      label="Ajuste (%)"
                      value={adjustText}
                      inputMode="decimal"
                      onChange={(event) => setAdjustText(event.target.value.replace(/[^0-9.-]/g, '').slice(0, 6))}
                    />
                  </div>
                </section>
              ) : baseType === 'seasons' ? (
                <section className="space-y-2">
                  <h4 className="text-sm font-medium">Margen por tramo de volumen</h4>
                  <p className="text-xs text-gray-500">
                    El factor se aplica según lo entregado en la base. Más de 100% da holgura; menos de 100% aprieta.
                  </p>
                  {tiers.map((tier, index) => {
                    const last = index === tiers.length - 1;
                    return (
                      <div key={index} className="flex flex-wrap items-end gap-3">
                        <span className="w-24 pb-2 text-sm text-gray-600">{last ? 'Desde el tope anterior' : 'Menos de'}</span>
                        {last ? (
                          <span className="w-44 pb-2 text-sm text-gray-600">sin tope</span>
                        ) : (
                          <div className="w-44">
                            <LimitInput label="Kilos entregados" digits={tier.upTo} onChange={(v) => updateTier(index, { upTo: v })} />
                          </div>
                        )}
                        <div className="w-32">
                          <TextField
                            label="Factor (%)"
                            value={tier.factor}
                            inputMode="numeric"
                            onChange={(event) => updateTier(index, { factor: digits(event.target.value).slice(0, 4) })}
                          />
                        </div>
                        {!last && tiers.length > 2 && (
                          <Button type="button" size="sm" variant="text" onClick={() => setTiers((c) => c.filter((_, i) => i !== index))}>
                            Quitar
                          </Button>
                        )}
                      </div>
                    );
                  })}
                  {tiers.length < 6 && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outlined"
                      onClick={() =>
                        setTiers((current) => [
                          ...current.slice(0, -1),
                          { upTo: '', factor: '100' },
                          current[current.length - 1],
                        ])
                      }
                    >
                      Agregar tramo
                    </Button>
                  )}
                </section>
              ) : (
                <p className="text-sm text-gray-600">
                  Con monto fijo todos reciben {formatQuantity(Number(fixedDigits), 'kg')}; no hay tramos.
                </p>
              )}

              <section className="flex flex-wrap items-end gap-4">
                {baseType === 'seasons' && (
                  <>
                    <div className="w-48">
                      <LimitInput label="Mínimo por productor (kg)" digits={minDigits} onChange={setMinDigits} />
                    </div>
                    <div className="w-48">
                      <LimitInput label="Máximo por productor (kg)" digits={maxDigits} onChange={setMaxDigits} />
                    </div>
                    <div className="w-44">
                      <LimitInput label="Redondear a (kg)" digits={roundDigits} onChange={setRoundDigits} />
                    </div>
                  </>
                )}
                <div className="w-64">
                  <LimitInput label="Precio de referencia ($/kg sin IVA)" digits={priceDigits} onChange={setPriceDigits} />
                </div>
              </section>
              <p className="text-xs text-gray-500">
                Con precio de referencia, el límite en pesos es kilos × precio. Sin precio, solo se asigna el límite en kilos.
              </p>

              <Switch
                label="Reemplazar los límites que ya existen (si no, se mantienen)"
                labelPosition="right"
                checked={replaceExisting}
                onChange={setReplaceExisting}
              />
            </>
          )}

          {step === 'preview' && preview && summary && (
            <>
              <section className="grid gap-3 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm sm:grid-cols-3">
                <div>
                  <span className="block text-xs uppercase text-gray-500">Se asignarán</span>
                  <strong className="text-lg">{summary.chosen.length} productores</strong>
                </div>
                <div>
                  <span className="block text-xs uppercase text-gray-500">Suma de límites</span>
                  <strong className="text-lg">{formatQuantity(summary.limitKg, 'kg')}</strong>
                  {summary.limitClp !== null && <span className="block">{formatQuantity(summary.limitClp, 'clp')}</span>}
                </div>
                <div>
                  <span className="block text-xs uppercase text-gray-500">Contra la base</span>
                  <strong className="text-lg">
                    {summary.change === null
                      ? '—'
                      : `${summary.change > 0 ? '+' : ''}${summary.change.toFixed(1).replace('.', ',')}%`}
                  </strong>
                  <span className="block">base {formatQuantity(summary.baseKg, 'kg')}</span>
                </div>
              </section>

              {(summary.noHistory > 0 || summary.drop > 0 || summary.keep > 0 || summary.skip > 0) && (
                <Alert variant="warning">
                  <ul className="list-disc pl-4">
                    {summary.drop > 0 && <li>{summary.drop} con un límite que baja más de 30% respecto a lo entregado.</li>}
                    {summary.noHistory > 0 && <li>{summary.noHistory} sin historial en la base.</li>}
                    {summary.keep > 0 && <li>{summary.keep} ya tienen límite y se mantienen.</li>}
                    {summary.skip > 0 && <li>{summary.skip} quedan sin límite.</li>}
                  </ul>
                </Alert>
              )}

              <BulkPreviewTable
                rows={preview.rows}
                edits={edits}
                referencePrice={referencePrice}
                onEdit={(producerId, edit) => setEdits((current) => ({ ...current, [producerId]: edit }))}
              />
            </>
          )}
        </div>

        <footer className="flex items-center justify-between border-t border-gray-200 px-6 py-4">
          <Button type="button" variant="outlined" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <div className="flex gap-2">
            {step !== 'base' && (
              <Button type="button" variant="outlined" disabled={busy} onClick={() => setStep(step === 'preview' ? 'rule' : 'base')}>
                Atrás
              </Button>
            )}
            {step === 'base' && (
              <Button
                type="button"
                onClick={() => {
                  const built = buildRule();
                  // En esta etapa solo importa la base; los tramos ya traen valores por defecto
                  if (typeof built === 'string' && !built.startsWith('Cada tramo') && !built.startsWith('El factor')) {
                    setError(built);
                    return;
                  }
                  setError(null);
                  setStep('rule');
                }}
              >
                Siguiente
              </Button>
            )}
            {step === 'rule' && (
              <Button type="button" loading={busy} onClick={() => void goToPreview()}>
                Ver vista previa
              </Button>
            )}
            {step === 'preview' && (
              <Button type="button" loading={busy} disabled={!summary || summary.chosen.length === 0} onClick={() => void apply()}>
                Aplicar {summary?.chosen.length ?? 0} límites
              </Button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
