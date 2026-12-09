'use client';

import { useEffect, useRef, useState } from 'react';

export interface MenuAction {
  label: string;
  description?: string;
  disabled?: boolean;
  onSelect: () => void;
}

/** Botón con menú desplegable; se cierra al elegir, al hacer clic fuera o con Escape. */
export default function ActionsMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex cursor-pointer items-center gap-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        {label}
        <span className="material-symbols-outlined text-lg leading-none" aria-hidden>
          expand_more
        </span>
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1 w-72 rounded-xl border border-gray-200 bg-white p-1 shadow-lg"
        >
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
              className="block w-full cursor-pointer rounded-lg px-3 py-2 text-left hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="block text-sm font-medium text-gray-800">{action.label}</span>
              {action.description && <span className="block text-xs text-gray-500">{action.description}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
