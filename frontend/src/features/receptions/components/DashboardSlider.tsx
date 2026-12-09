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
import type { ReceptionListItem } from '../types/receptions.types';
import {
  PendingReceptionsList,
  PendingReceptionsQuery,
  ReceptionDetail,
} from './PendingReceptionsPanel';

const OpenPendingContext = createContext<(query: PendingReceptionsQuery) => void>(() => {});

export const useOpenPendingReceptions = () => useContext(OpenPendingContext);

/**
 * Columnas en cascada: panel principal | lista | detalle.
 * Cada paso agrega una columna a la derecha y el panel principal se reacomoda.
 */
export default function DashboardSlider({ children }: { children: ReactNode }) {
  const [columns, setColumns] = useState(0);
  const [query, setQuery] = useState<PendingReceptionsQuery | null>(null);
  const [selected, setSelected] = useState<ReceptionListItem | null>(null);
  const [openCount, setOpenCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const open = useCallback((next: PendingReceptionsQuery) => {
    clearTimeout(closeTimer.current);
    setQuery(next);
    setSelected(null);
    setOpenCount((count) => count + 1); // recarga la lista en cada apertura
    setColumns(1);
  }, []);

  /** Deja `keep` columnas: primero desplaza de vuelta y luego las quita. */
  const closeTo = useCallback((keep: number) => {
    const container = containerRef.current;
    if (!container) return;
    const removed = Array.from(container.children).slice(keep + 1) as HTMLElement[];
    const removedWidth = removed.reduce((total, column) => total + column.offsetWidth, 0);
    container.scrollTo({
      left: Math.max(0, container.scrollWidth - removedWidth - container.clientWidth),
      behavior: 'smooth',
    });
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setColumns(keep), 300);
  }, []);

  // Al agregar una columna, desplazar hasta que quede a la vista.
  useEffect(() => {
    const container = containerRef.current;
    if (columns > 0) container?.scrollTo({ left: container.scrollWidth, behavior: 'smooth' });
  }, [columns, openCount]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && columns > 0) closeTo(columns - 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [columns, closeTo]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  return (
    <OpenPendingContext.Provider value={open}>
      <div ref={containerRef} className="flex h-full overflow-x-auto overflow-y-hidden print:h-auto">
        {/* Se angosta al abrir columnas; sus tarjetas se reacomodan hacia abajo */}
        <div className="relative w-full shrink-0 bg-white [container-type:inline-size] md:w-auto md:min-w-[320px] md:flex-1 md:shrink">
          {/* El fondo queda fijo y el contenido se desplaza sobre él */}
          <AuroraBackground />
          <div data-dashboard-scroll className="relative h-full overflow-y-auto">
            {children}
          </div>
        </div>
        {columns >= 1 && query && (
          <div className="w-full shrink-0 motion-safe:animate-[column-in_0.25s_ease-out] md:w-[clamp(560px,45vw,760px)]">
            <PendingReceptionsList
              key={openCount}
              {...query}
              selectedId={columns === 2 ? selected?.id : undefined}
              onSelect={(reception) => {
                clearTimeout(closeTimer.current);
                setSelected(reception);
                setColumns(2);
              }}
              onClose={() => closeTo(0)}
            />
          </div>
        )}
        {columns === 2 && selected && (
          <div className="w-full shrink-0 motion-safe:animate-[column-in_0.25s_ease-out] md:w-[clamp(320px,24vw,420px)]">
            <ReceptionDetail reception={selected} onClose={() => closeTo(1)} />
          </div>
        )}
      </div>
    </OpenPendingContext.Provider>
  );
}
