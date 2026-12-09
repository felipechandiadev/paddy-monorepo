'use client';

import {
  KeyboardEvent,
  PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

const STORAGE_KEY = 'paddy.dashboard.order';
const SLIDE: KeyframeAnimationOptions = { duration: 260, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' };
const listeners = new Set<() => void>();
// También se actualiza si el orden cambia en otra pestaña
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
};

function parse(saved: string | null): string[] {
  try {
    const value = JSON.parse(saved ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function save(order: string[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  listeners.forEach((listener) => listener());
}

function move(order: string[], id: string, to: number): string[] {
  const next = order.filter((item) => item !== id);
  next.splice(to, 0, id);
  return next;
}

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const cardsIn = (grid: HTMLElement) => Array.from(grid.querySelectorAll<HTMLElement>('[data-card-id]'));

interface Drag {
  el: HTMLElement;
  /** Punto de la tarjeta desde donde se tomó. */
  grabX: number;
  grabY: number;
  x: number;
  y: number;
}

/**
 * Orden de las tarjetas, guardado en este navegador, y cómo cambiarlo arrastrando:
 * la tarjeta sigue al puntero y las demás se deslizan para abrirle espacio.
 * Las posiciones se leen con offset*, que ignora las animaciones en curso.
 */
export function useCardOrder(defaultIds: string[]) {
  const saved = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(STORAGE_KEY),
    () => null,
  );
  const order = useMemo(() => {
    const known = parse(saved).filter((id) => defaultIds.includes(id));
    // Las tarjetas nuevas (o sin posición guardada) van al final
    return [...new Set([...known, ...defaultIds])];
  }, [saved, defaultIds]);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const gridRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const positions = useRef(new Map<string, { left: number; top: number }>());
  const stopDrag = useRef<() => void>(undefined);

  /** Pone la tarjeta bajo el puntero y el recuadro en el lugar donde caerá. */
  const follow = useCallback(() => {
    const current = drag.current;
    const grid = gridRef.current;
    const slot = slotRef.current;
    if (!current || !grid || !slot) return;
    const { el } = current;
    const box = grid.getBoundingClientRect();
    const dx = current.x - box.left - current.grabX - el.offsetLeft;
    const dy = current.y - box.top - current.grabY - el.offsetTop;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    Object.assign(slot.style, {
      display: 'block',
      left: `${el.offsetLeft}px`,
      top: `${el.offsetTop}px`,
      width: `${el.offsetWidth}px`,
      height: `${el.offsetHeight}px`,
    });
  }, []);

  // Tras reordenar, las tarjetas se deslizan desde donde estaban
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    for (const el of cardsIn(grid)) {
      const id = el.dataset.cardId!;
      const before = positions.current.get(id);
      positions.current.set(id, { left: el.offsetLeft, top: el.offsetTop });
      if (!before || el === drag.current?.el || reducedMotion()) continue;
      const dx = before.left - el.offsetLeft;
      const dy = before.top - el.offsetTop;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], SLIDE);
    }
    follow();
  }, [order, follow]);

  useEffect(() => () => stopDrag.current?.(), []);

  // Al cambiar el número de columnas (p. ej. al abrir un detalle), las tarjetas se deslizan
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const columnCount = () => getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    let columns = columnCount();
    const observer = new ResizeObserver(() => {
      const next = columnCount();
      const changed = next !== columns;
      columns = next;
      for (const el of cardsIn(grid)) {
        const id = el.dataset.cardId!;
        const before = positions.current.get(id);
        positions.current.set(id, { left: el.offsetLeft, top: el.offsetTop });
        if (!changed || !before || drag.current || reducedMotion()) continue;
        const dx = before.left - el.offsetLeft;
        const dy = before.top - el.offsetTop;
        if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], SLIDE);
      }
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, []);

  const handleProps = useCallback(
    (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        const el = event.currentTarget.closest<HTMLElement>('[data-card-id]');
        const grid = gridRef.current;
        if (event.button !== 0 || !el || !grid || drag.current) return;
        event.preventDefault();

        const rect = el.getBoundingClientRect();
        drag.current = {
          el,
          grabX: event.clientX - rect.left,
          grabY: event.clientY - rect.top,
          x: event.clientX,
          y: event.clientY,
        };
        // Posiciones al día (el ancho pudo cambiar desde el último reordenamiento)
        for (const card of cardsIn(grid)) {
          positions.current.set(card.dataset.cardId!, { left: card.offsetLeft, top: card.offsetTop });
        }
        const scroller = el.closest<HTMLElement>('[data-dashboard-scroll]');
        let current = order;
        let lastTarget: string | undefined;
        setDraggingId(id);
        follow();

        const onMove = (e: globalThis.PointerEvent) => {
          if (!drag.current) return;
          drag.current.x = e.clientX;
          drag.current.y = e.clientY;
          // Desplaza el panel al acercarse a sus bordes
          if (scroller) {
            const { top, bottom } = scroller.getBoundingClientRect();
            if (e.clientY < top + 60) scroller.scrollBy(0, -14);
            else if (e.clientY > bottom - 60) scroller.scrollBy(0, 14);
          }
          follow();

          const box = grid.getBoundingClientRect();
          const x = e.clientX - box.left;
          const y = e.clientY - box.top;
          const target = cardsIn(grid).find(
            (card) =>
              card !== el &&
              x >= card.offsetLeft &&
              x <= card.offsetLeft + card.offsetWidth &&
              y >= card.offsetTop &&
              y <= card.offsetTop + card.offsetHeight,
          )?.dataset.cardId;
          // No vuelve a intercambiar con la misma tarjeta hasta salir de ella
          if (target && target !== lastTarget) {
            current = move(current, id, current.indexOf(target));
            save(current);
          }
          lastTarget = target;
        };

        const onEnd = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onEnd);
          window.removeEventListener('pointercancel', onEnd);
          stopDrag.current = undefined;
          drag.current = null;
          const from = el.style.transform;
          el.style.transform = '';
          if (slotRef.current) slotRef.current.style.display = 'none';
          // Aterriza suavemente en su lugar
          if (!reducedMotion()) el.animate([{ transform: from }, { transform: 'none' }], SLIDE);
          setDraggingId(null);
        };
        stopDrag.current = onEnd;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
      },
      onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
        const step = ['ArrowLeft', 'ArrowUp'].includes(event.key)
          ? -1
          : ['ArrowRight', 'ArrowDown'].includes(event.key)
            ? 1
            : 0;
        if (!step) return;
        event.preventDefault();
        const to = order.indexOf(id) + step;
        if (to < 0 || to >= order.length) return;
        save(move(order, id, to));
        // El nodo puede cambiar de lugar: se mantiene el foco en su asa
        const button = event.currentTarget;
        requestAnimationFrame(() => button.focus());
      },
    }),
    [order, follow],
  );

  return { order, draggingId, handleProps, gridRef, slotRef };
}
