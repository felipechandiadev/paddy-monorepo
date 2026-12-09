'use client';

import { useCallback, useEffect, useState } from 'react';
import { usePermissions } from '@/providers/PermissionsProvider';
import Alert from '@/shared/components/ui/Alert/Alert';
import { Button } from '@/shared/components/ui/Button/Button';
import Dialog from '@/shared/components/ui/Dialog/Dialog';
import Select from '@/shared/components/ui/Select/Select';
import { TextField } from '@/shared/components/ui/TextField/TextField';
import {
  copyPurchaseLimits,
  fetchLastBulk,
  fetchLimitOverview,
  fetchSeasonTotal,
  removePurchaseLimit,
  saveLimitSettings,
  savePurchaseLimit,
  undoBulkLimits,
} from '../actions/limits.action';
import { notifyLimitsChanged } from '../events';
import type { BulkLastBatch, LimitOverview, LimitSettings, SeasonTotal } from '../types';
import ActionsMenu from './ActionsMenu';
import BulkAssignDialog from './BulkAssignDialog';
import LimitsSummary from './LimitsSummary';
import LimitsTable from './LimitsTable';
import SeasonTotalSection from './SeasonTotalSection';
import { LEVEL_COLOR } from './TrafficLight';

export interface SeasonChoice {
  id: number;
  name: string;
  isActive?: boolean;
}

type Panel = 'bulk' | 'total' | 'rules' | 'copy' | null;

export default function PurchaseLimitsPage({ seasons }: { seasons: SeasonChoice[] }) {
  const { isAdmin } = usePermissions();
  const [seasonId, setSeasonId] = useState(
    () => (seasons.find((season) => season.isActive) ?? seasons[0])?.id ?? 0,
  );
  const [overview, setOverview] = useState<LimitOverview | null>(null);
  const [total, setTotal] = useState<SeasonTotal | null>(null);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const [version, setVersion] = useState(0);
  const [panel, setPanel] = useState<Panel>(null);
  const [lastBulk, setLastBulk] = useState<BulkLastBatch | null>(null);

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    void Promise.all([fetchLimitOverview(seasonId), fetchSeasonTotal(seasonId)]).then(([limits, totals]) => {
      if (cancelled) return;
      if (limits.success) setOverview(limits.data);
      else setMessage({ error: true, text: limits.error });
      setTotal(totals.success ? totals.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, version]);

  useEffect(() => {
    if (!seasonId || !isAdmin) return;
    let cancelled = false;
    void fetchLastBulk(seasonId).then((response) => {
      if (!cancelled) setLastBulk(response.success ? response.data : null);
    });
    return () => {
      cancelled = true;
    };
  }, [seasonId, isAdmin, version]);

  const refresh = useCallback(() => {
    setVersion((current) => current + 1);
    notifyLimitsChanged();
  }, []);

  /** Ejecuta un cambio, muestra el resultado y vuelve a leer la tabla. */
  const run = useCallback(
    async (change: Promise<{ success: boolean; error?: string }>, done: string) => {
      setMessage(null);
      const response = await change;
      setMessage(
        response.success
          ? { error: false, text: done }
          : { error: true, text: response.error ?? 'No se pudo guardar' },
      );
      if (response.success) refresh();
    },
    [refresh],
  );

  if (seasons.length === 0) {
    return <p className="text-gray-600">Primero crea una temporada.</p>;
  }

  const current = overview?.seasonId === seasonId ? overview : null;
  const currentTotal = total?.seasonId === seasonId ? total : null;
  const baseSeasons = seasons.filter((season) => season.id !== seasonId);
  const seasonName = seasons.find((season) => season.id === seasonId)?.name ?? '';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="w-72">
          <Select
            label="Temporada"
            options={seasons.map((season) => ({ id: season.id, label: season.name }))}
            value={seasonId}
            onChange={(value) => {
              if (value === null) return;
              setSeasonId(Number(value));
              setMessage(null);
            }}
          />
        </div>
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={() => setPanel('total')}>
              Definir límite total
            </Button>
            <ActionsMenu
              label="Acciones masivas"
              actions={[
                {
                  label: 'Asignar a todos',
                  description: 'Calcula un límite por productor desde una base y lo revisas antes de aplicar.',
                  onSelect: () => setPanel('bulk'),
                },
                {
                  label: 'Copiar límites de otra temporada',
                  description: 'Trae los límites tal como estaban.',
                  disabled: baseSeasons.length === 0,
                  onSelect: () => setPanel('copy'),
                },
                {
                  label: 'Deshacer última asignación',
                  description: lastBulk
                    ? `Revierte la asignación masiva de ${lastBulk.count} productores.`
                    : 'No hay una asignación masiva para deshacer.',
                  disabled: !lastBulk,
                  onSelect: () => {
                    if (lastBulk && window.confirm(`¿Deshacer la última asignación masiva (${lastBulk.count} productores)?`)) {
                      void run(undoBulkLimits(seasonId), 'Asignación masiva deshecha');
                    }
                  },
                },
              ]}
            />
          </div>
        )}
      </div>

      {message && <Alert variant={message.error ? 'error' : 'success'}>{message.text}</Alert>}

      <LimitsSummary
        total={currentTotal}
        rows={current?.rows ?? []}
        settings={current?.settings ?? { warningPct: 60, dangerPct: 85 }}
        isAdmin={isAdmin}
        onEditTotal={() => setPanel('total')}
        onEditRules={() => setPanel('rules')}
      />

      <LimitsTable
        rows={current?.rows ?? null}
        isAdmin={isAdmin}
        onSave={(row, amounts) =>
          run(savePurchaseLimit(seasonId, row.producerId, amounts), `Límites de ${row.name} guardados`)
        }
        onRemove={(row) => run(removePurchaseLimit(seasonId, row.producerId), `Límites de ${row.name} quitados`)}
      />

      {panel === 'bulk' && (
        <BulkAssignDialog
          seasonId={seasonId}
          seasonName={seasonName}
          baseSeasons={baseSeasons}
          onClose={() => setPanel(null)}
          onApplied={(applied) => {
            setPanel(null);
            setMessage({ error: false, text: `Límites asignados: ${applied}` });
            refresh();
          }}
        />
      )}

      <Dialog open={panel === 'total'} onClose={() => setPanel(null)} title="Límite total de la temporada" size="lg" hideActions showCloseButton>
        <SeasonTotalSection
          seasonId={seasonId}
          baseSeasons={baseSeasons}
          isAdmin={isAdmin}
          version={version}
          onSaved={() => setVersion((value) => value + 1)}
        />
      </Dialog>

      <Dialog open={panel === 'rules'} onClose={() => setPanel(null)} title="Reglas del semáforo" size="md" hideActions showCloseButton>
        {current && (
          <RulesForm
            key={`${current.settings.warningPct}-${current.settings.dangerPct}`}
            settings={current.settings}
            onSave={async (settings) => {
              setPanel(null);
              await run(saveLimitSettings(settings), 'Semáforo actualizado');
            }}
          />
        )}
      </Dialog>

      <Dialog open={panel === 'copy'} onClose={() => setPanel(null)} title="Copiar límites de otra temporada" size="sm" hideActions showCloseButton>
        <CopyForm
          key={seasonId}
          seasons={baseSeasons}
          onCopy={async (fromSeasonId) => {
            const response = await copyPurchaseLimits(seasonId, fromSeasonId);
            setPanel(null);
            if (!response.success) return setMessage({ error: true, text: response.error });
            setMessage({ error: false, text: `Límites copiados: ${response.data.copied}` });
            refresh();
          }}
        />
      </Dialog>
    </div>
  );
}

function RulesForm({ settings, onSave }: { settings: LimitSettings; onSave: (settings: LimitSettings) => Promise<void> }) {
  const [warningPct, setWarning] = useState(String(settings.warningPct));
  const [dangerPct, setDanger] = useState(String(settings.dangerPct));
  const [busy, setBusy] = useState(false);
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 3);
  const warning = Number(warningPct);
  const danger = Number(dangerPct);
  const valid = warning > 0 && danger > warning && danger <= 100;

  const preview = [
    ['ok', `Verde: menos de ${warning || '…'}%`],
    ['warning', `Amarillo: de ${warning || '…'}% a menos de ${danger || '…'}%`],
    ['danger', `Naranja: de ${danger || '…'}% a 100%`],
    ['exceeded', 'Rojo: sobre 100%'],
  ] as const;

  return (
    <form
      className="space-y-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid) return;
        setBusy(true);
        await onSave({ warningPct: warning, dangerPct: danger });
        setBusy(false);
      }}
    >
      <div className="flex gap-4">
        <TextField label="Amarillo desde (%)" value={warningPct} onChange={(e) => setWarning(digits(e.target.value))} inputMode="numeric" required />
        <TextField label="Naranja desde (%)" value={dangerPct} onChange={(e) => setDanger(digits(e.target.value))} inputMode="numeric" required />
      </div>
      <ul className="space-y-1 text-sm text-gray-700">
        {preview.map(([level, text]) => (
          <li key={level} className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: LEVEL_COLOR[level] }} aria-hidden />
            {text}
          </li>
        ))}
      </ul>
      {!valid && <p className="text-xs text-red-600">El naranja debe ser mayor que el amarillo y no pasar de 100.</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={!valid} loading={busy}>
          Guardar reglas
        </Button>
      </div>
    </form>
  );
}

function CopyForm({ seasons, onCopy }: { seasons: SeasonChoice[]; onCopy: (fromSeasonId: number) => Promise<void> }) {
  const [from, setFrom] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-4">
      <Select
        label="Copiar desde"
        options={seasons.map((season) => ({ id: season.id, label: season.name }))}
        value={from}
        onChange={(value) => setFrom(value === null ? null : Number(value))}
      />
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={!from}
          loading={busy}
          onClick={async () => {
            if (!from) return;
            setBusy(true);
            await onCopy(from);
            setBusy(false);
          }}
        >
          Copiar límites
        </Button>
      </div>
    </div>
  );
}
