'use client';

import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import AuroraBackground from '@/features/dashboard/components/AuroraBackground';
import ProducerPanelDetail from '@/features/producers/components/panel/ProducerPanelDetail';
import ProducersPanel, { ProducersPanelQuery } from '@/features/producers/components/panel/ProducersPanel';
import type { Producer } from '@/features/producers/types/producers.types';
import AdvancesEvaluationPanel, {
  AdvancesEvaluationQuery,
} from '@/features/advances-evaluation/components/AdvancesEvaluationPanel';
import {
  CompletedSettlementsList,
  CompletedSettlementsQuery,
} from '@/features/settlements-panel/components/CompletedSettlementsList';
import { SettlementDetail } from '@/features/settlements-panel/components/SettlementDetail';
import type { Settlement } from '@/features/finances/types/finances.types';
import LimitDetailPanel, { LimitDetailQuery } from '@/features/purchase-limits/components/LimitDetailPanel';
import LimitsPanel, { LimitsQuery } from '@/features/purchase-limits/components/LimitsPanel';
import type { ReceptionListItem } from '../types/receptions.types';
import {
  PendingReceptionsList,
  PendingReceptionsQuery,
  ReceptionDetail,
} from './PendingReceptionsPanel';

const OpenPendingContext = createContext<(query: PendingReceptionsQuery) => void>(() => {});

export const useOpenPendingReceptions = () => useContext(OpenPendingContext);

const OpenLimitsContext = createContext<(query: LimitsQuery) => void>(() => {});

export const useOpenLimits = () => useContext(OpenLimitsContext);

const OpenProducersContext = createContext<(query: ProducersPanelQuery) => void>(() => {});

export const useOpenProducers = () => useContext(OpenProducersContext);

const OpenAdvancesContext = createContext<(query: AdvancesEvaluationQuery) => void>(() => {});

export const useOpenAdvancesEvaluation = () => useContext(OpenAdvancesContext);

const OpenSettlementsContext = createContext<(query: CompletedSettlementsQuery) => void>(() => {});

export const useOpenCompletedSettlements = () => useContext(OpenSettlementsContext);

const DURATION_MS = 350;
const LIST_WIDTH = 'md:w-[clamp(560px,45vw,760px)]';
const DETAIL_WIDTH = 'md:w-[clamp(320px,24vw,420px)]';

/** La columna crece desde cero (o vuelve a cero); su contenido mantiene el ancho final. */
function Column({ width, closing, children }: { width: string; closing: boolean; children: ReactNode }) {
  return (
    <div
      className={`w-full shrink-0 overflow-hidden ${width} ${
        closing
          ? 'pointer-events-none motion-safe:animate-[column-close_0.35s_cubic-bezier(0.22,0.8,0.24,1)_forwards]'
          : 'motion-safe:animate-[column-open_0.35s_cubic-bezier(0.22,0.8,0.24,1)]'
      }`}
    >
      <div className={`h-full w-screen ${width}`}>{children}</div>
    </div>
  );
}

/**
 * Columnas en cascada: panel principal | lista | detalle.
 * Cada paso agrega una columna a la derecha y el panel principal se reacomoda.
 */
export default function DashboardSlider({ children }: { children: ReactNode }) {
  const [columns, setColumns] = useState(0);
  /** Columnas que quedarán al terminar la animación de cierre. */
  const [closingTo, setClosingTo] = useState<number | null>(null);
  const [query, setQuery] = useState<PendingReceptionsQuery | null>(null);
  const [selected, setSelected] = useState<ReceptionListItem | null>(null);
  /** Si hay consulta de límites, la columna muestra límites en vez de recepciones. */
  const [limits, setLimits] = useState<LimitsQuery | null>(null);
  /** Productor elegido en la columna de límites; abre la columna de detalle. */
  const [limitDetail, setLimitDetail] = useState<LimitDetailQuery | null>(null);
  /** Si hay consulta de productores, la columna muestra el listado de productores. */
  const [producers, setProducers] = useState<ProducersPanelQuery | null>(null);
  const [producerSel, setProducerSel] = useState<Producer | null>(null);
  /** Si hay consulta de anticipos, la columna muestra su evaluación (sin columna de detalle). */
  const [advances, setAdvances] = useState<AdvancesEvaluationQuery | null>(null);
  /** Si hay consulta de liquidaciones, la columna lista las completadas; el detalle abre al elegir una. */
  const [settlements, setSettlements] = useState<CompletedSettlementsQuery | null>(null);
  const [settlementSel, setSettlementSel] = useState<Settlement | null>(null);
  const [openCount, setOpenCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const cancelClose = useCallback(() => {
    clearTimeout(closeTimer.current);
    setClosingTo(null);
  }, []);

  const open = useCallback(
    (next: PendingReceptionsQuery) => {
      cancelClose();
      setQuery(next);
      setLimits(null);
      setProducers(null);
      setAdvances(null);
      setSettlements(null);
      setSelected(null);
      setOpenCount((count) => count + 1); // recarga la lista en cada apertura
      setColumns(1);
    },
    [cancelClose],
  );

  const openLimits = useCallback(
    (next: LimitsQuery) => {
      cancelClose();
      setLimits(next);
      setQuery(null);
      setProducers(null);
      setAdvances(null);
      setSettlements(null);
      setSelected(null);
      setLimitDetail(null);
      setOpenCount((count) => count + 1);
      setColumns(1);
    },
    [cancelClose],
  );

  const openProducers = useCallback(
    (next: ProducersPanelQuery) => {
      cancelClose();
      setProducers(next);
      setQuery(null);
      setLimits(null);
      setAdvances(null);
      setSettlements(null);
      setSelected(null);
      setLimitDetail(null);
      setProducerSel(null);
      setOpenCount((count) => count + 1);
      setColumns(1);
    },
    [cancelClose],
  );

  const openAdvances = useCallback(
    (next: AdvancesEvaluationQuery) => {
      cancelClose();
      setAdvances(next);
      setSettlements(null);
      setQuery(null);
      setLimits(null);
      setProducers(null);
      setSelected(null);
      setLimitDetail(null);
      setProducerSel(null);
      setOpenCount((count) => count + 1);
      setColumns(1);
    },
    [cancelClose],
  );

  const openSettlements = useCallback(
    (next: CompletedSettlementsQuery) => {
      cancelClose();
      setSettlements(next);
      setAdvances(null);
      setQuery(null);
      setLimits(null);
      setProducers(null);
      setSelected(null);
      setLimitDetail(null);
      setProducerSel(null);
      setSettlementSel(null);
      setOpenCount((count) => count + 1);
      setColumns(1);
    },
    [cancelClose],
  );

  const closeTo = useCallback((keep: number) => {
    clearTimeout(closeTimer.current);
    setClosingTo(keep);
    closeTimer.current = setTimeout(() => {
      setColumns(keep);
      setClosingTo(null);
    }, DURATION_MS);
  }, []);

  // Si las columnas no caben (celular), el desplazamiento acompaña a la que se abre
  useEffect(() => {
    const container = containerRef.current;
    if (!container || columns === 0) return;
    const start = performance.now();
    let frame = requestAnimationFrame(function follow(now) {
      container.scrollLeft = container.scrollWidth;
      if (now - start < DURATION_MS + 50) frame = requestAnimationFrame(follow);
    });
    return () => cancelAnimationFrame(frame);
  }, [columns, openCount]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const remaining = closingTo ?? columns;
      if (event.key === 'Escape' && remaining > 0) closeTo(remaining - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [columns, closingTo, closeTo]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  return (
    <OpenPendingContext.Provider value={open}>
    <OpenLimitsContext.Provider value={openLimits}>
    <OpenProducersContext.Provider value={openProducers}>
    <OpenAdvancesContext.Provider value={openAdvances}>
    <OpenSettlementsContext.Provider value={openSettlements}>
      <div ref={containerRef} className="flex h-full overflow-x-auto overflow-y-hidden print:h-auto">
        {/* Se angosta al abrir columnas; sus tarjetas se reacomodan hacia abajo */}
        <div className="relative w-full shrink-0 bg-white [container-type:inline-size] md:w-auto md:min-w-[320px] md:flex-1 md:shrink">
          {/* El fondo queda fijo y el contenido se desplaza sobre él */}
          <AuroraBackground />
          <div data-dashboard-scroll className="relative h-full overflow-y-auto">
            {children}
          </div>
        </div>
        {columns >= 1 && limits && (
          <Column width={LIST_WIDTH} closing={closingTo !== null && closingTo < 1}>
            <LimitsPanel
              key={openCount}
              {...limits}
              selectedId={columns === 2 ? limitDetail?.producerId : undefined}
              onSelect={(row) => {
                cancelClose();
                setLimitDetail({
                  seasonId: limits.seasonId,
                  seasonLabel: limits.seasonLabel,
                  producerId: row.producerId,
                  name: row.name,
                  rut: row.rut,
                });
                setColumns(2);
              }}
              onClose={() => closeTo(0)}
            />
          </Column>
        )}
        {columns >= 1 && settlements && (
          <Column width={LIST_WIDTH} closing={closingTo !== null && closingTo < 1}>
            <CompletedSettlementsList
              key={openCount}
              {...settlements}
              selectedId={columns === 2 ? settlementSel?.id : undefined}
              onSelect={(settlement) => {
                cancelClose();
                setSettlementSel(settlement);
                setColumns(2);
              }}
              onClose={() => closeTo(0)}
            />
          </Column>
        )}
        {columns >= 1 && advances && (
          <Column width={LIST_WIDTH} closing={closingTo !== null && closingTo < 1}>
            <AdvancesEvaluationPanel key={openCount} {...advances} onClose={() => closeTo(0)} />
          </Column>
        )}
        {columns >= 1 && producers && (
          <Column width={LIST_WIDTH} closing={closingTo !== null && closingTo < 1}>
            <ProducersPanel
              key={openCount}
              {...producers}
              selectedId={columns === 2 ? Number(producerSel?.id) : undefined}
              onSelect={(producer) => {
                cancelClose();
                setProducerSel(producer);
                setColumns(2);
              }}
              onClose={() => closeTo(0)}
            />
          </Column>
        )}
        {columns >= 1 && query && (
          <Column width={LIST_WIDTH} closing={closingTo !== null && closingTo < 1}>
            <PendingReceptionsList
              key={openCount}
              {...query}
              selectedId={columns === 2 ? selected?.id : undefined}
              onSelect={(reception) => {
                cancelClose();
                setSelected(reception);
                setColumns(2);
              }}
              onClose={() => closeTo(0)}
            />
          </Column>
        )}
        {columns === 2 && limits && limitDetail && (
          <Column width={DETAIL_WIDTH} closing={closingTo !== null && closingTo < 2}>
            <LimitDetailPanel key={limitDetail.producerId} {...limitDetail} onClose={() => closeTo(1)} />
          </Column>
        )}
        {columns === 2 && producers && producerSel && (
          <Column width={DETAIL_WIDTH} closing={closingTo !== null && closingTo < 2}>
            <ProducerPanelDetail
              key={producerSel.id}
              producer={producerSel}
              defaultSeasonId={producers.seasonId}
              onClose={() => closeTo(1)}
            />
          </Column>
        )}
        {columns === 2 && settlements && settlementSel && (
          <Column width={DETAIL_WIDTH} closing={closingTo !== null && closingTo < 2}>
            <SettlementDetail key={settlementSel.id} settlement={settlementSel} onClose={() => closeTo(1)} />
          </Column>
        )}
        {columns === 2 && selected && (
          <Column width={DETAIL_WIDTH} closing={closingTo !== null && closingTo < 2}>
            <ReceptionDetail reception={selected} onClose={() => closeTo(1)} />
          </Column>
        )}
      </div>
    </OpenSettlementsContext.Provider>
    </OpenAdvancesContext.Provider>
    </OpenProducersContext.Provider>
    </OpenLimitsContext.Provider>
    </OpenPendingContext.Provider>
  );
}
