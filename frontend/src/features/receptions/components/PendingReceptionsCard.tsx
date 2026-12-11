'use client';

import { useState } from 'react';
import PendingReceptionsPanel from './PendingReceptionsPanel';

interface Props {
  count: number;
  seasonId?: number;
  seasonLabel: string;
}

export default function PendingReceptionsCard({ count, seasonId, seasonLabel }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="cursor-pointer rounded-xl border border-white/15 bg-white/10 px-4 py-3 text-left backdrop-blur-sm transition hover:border-white/40 hover:bg-white/20"
      >
        <span className="block text-xs uppercase tracking-wide text-slate-300">
          Recepciones por liquidar
        </span>
        <span className="mt-1 block text-lg font-semibold">
          {new Intl.NumberFormat('es-CL').format(count)} pendientes
        </span>
        <span className="mt-0.5 block text-[10px] text-slate-400">Ver detalle →</span>
      </button>
      {open && (
        <PendingReceptionsPanel
          expectedCount={count}
          seasonId={seasonId}
          seasonLabel={seasonLabel}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
