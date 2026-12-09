'use client';

import { KeyboardEvent, PointerEvent, useCallback, useMemo, useState, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'paddy.dashboard.order';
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

/** Orden de las tarjetas, guardado en este navegador, y cómo cambiarlo arrastrando. */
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

  const handleProps = useCallback(
    (id: string) => ({
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        if (event.button !== 0) return;
        event.preventDefault();
        const scroller = event.currentTarget.closest<HTMLElement>('[data-dashboard-scroll]');
        let current = order;
        setDraggingId(id);

        const onMove = (e: globalThis.PointerEvent) => {
          // Desplaza el panel al acercarse a sus bordes
          if (scroller) {
            const { top, bottom } = scroller.getBoundingClientRect();
            if (e.clientY < top + 60) scroller.scrollBy(0, -14);
            else if (e.clientY > bottom - 60) scroller.scrollBy(0, 14);
          }
          const target = document
            .elementFromPoint(e.clientX, e.clientY)
            ?.closest<HTMLElement>('[data-card-id]')?.dataset.cardId;
          if (!target || target === id) return;
          current = move(current, id, current.indexOf(target));
          save(current);
        };
        const onEnd = () => {
          setDraggingId(null);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onEnd);
          window.removeEventListener('pointercancel', onEnd);
        };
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
    [order],
  );

  return { order, draggingId, handleProps };
}
