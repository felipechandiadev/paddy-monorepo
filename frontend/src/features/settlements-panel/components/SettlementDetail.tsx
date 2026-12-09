'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useReactToPrint } from 'react-to-print';
import { fetchSettlementById } from '@/features/finances/actions/finances.action';
import SettlementToPrint from '@/features/finances/components/SettlementToPrint';
import type { Settlement } from '@/features/finances/types/finances.types';
import { formatChileanRut } from '@/shared/utils/chileanRutFormatter';
import { formatDay, formatKg, formatMoney, paddyKgOf, settlementDay } from '../format';

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1 ${strong ? 'font-semibold' : ''}`}>
      <span className={strong ? '' : 'text-gray-600'}>{label}</span>
      <span className="whitespace-nowrap">{value}</span>
    </div>
  );
}

/** Columna de detalle: una liquidación con su desglose, recepciones y anticipos. */
export function SettlementDetail({ settlement, onClose }: { settlement: Settlement; onClose: () => void }) {
  const [full, setFull] = useState<Settlement | null>(null);
  const [failed, setFailed] = useState(false);
  const printRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchSettlementById(settlement.id).then((result) => {
      if (cancelled) return;
      if (result) setFull(result);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [settlement.id]);

  const handlePrint = useReactToPrint({
    contentRef: printRef,
    documentTitle: `Liquidacion-${settlement.id}`,
    pageStyle: '@page { size: letter landscape; margin: 10mm; }',
  });

  const data = full ?? settlement;
  const receptions = full?.settlementReceptions ?? [];
  const advances = full?.settlementAdvances ?? [];

  return (
    <section
      aria-label={`Liquidación ${settlement.id}`}
      className="flex h-full flex-col overflow-hidden border-l border-gray-200 bg-white"
    >
      <header className="flex items-start justify-between gap-3 border-b border-gray-200 p-4">
        <div>
          <h2 className="text-lg font-semibold">Liquidación #{data.id}</h2>
          <p className="text-sm text-gray-500">
            {formatDay(settlementDay(data))} · {data.season?.name ?? ''}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handlePrint()}
            disabled={!full}
            title="Imprimir"
            aria-label="Imprimir liquidación"
            className="flex h-10 w-10 items-center justify-center rounded-full text-gray-700 hover:bg-gray-100 disabled:opacity-40"
          >
            <span className="material-symbols-outlined text-2xl" aria-hidden>print</span>
          </button>
          <button type="button" onClick={onClose} aria-label="Cerrar columna" className="font-semibold">
            <span className="text-sm text-sky-700 md:hidden">← Volver</span>
            <span className="hidden text-2xl leading-none text-gray-500 hover:text-gray-900 md:inline">×</span>
          </button>
        </div>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
        <div>
          <p className="text-base font-semibold">{data.producer?.name ?? `Productor ${data.producerId}`}</p>
          <p className="text-gray-500">{formatChileanRut(data.producer?.rut ?? '')}</p>
        </div>

        <div className="divide-y divide-gray-100 rounded-xl bg-gray-50 px-3 py-1">
          <Line label="Paddy neto" value={`${formatKg(paddyKgOf(data))} kg`} />
          <Line label="Recepciones" value={String(data.totalReceptions ?? receptions.length)} />
          <Line label="Valor del paddy" value={formatMoney(data.totalPrice)} />
          <Line label="IVA del arroz" value={formatMoney(data.ivaRice)} />
          <Line label="Servicios (secado)" value={formatMoney(data.servicesTotal)} />
          <Line label="Anticipos descontados" value={formatMoney(data.totalAdvances)} />
          <Line label="Intereses" value={formatMoney(data.interestTotal)} />
          <Line label="Total liquidación" value={formatMoney(data.liquidationTotal)} strong />
        </div>

        {failed && <p className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">No se pudo cargar el detalle completo.</p>}
        {!full && !failed && <p className="text-gray-500">Cargando detalle…</p>}

        {receptions.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">Recepciones ({receptions.length})</h3>
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-1 pr-2">Guía</th>
                  <th className="py-1 pr-2">Fecha</th>
                  <th className="py-1 pr-2 text-right">Kg</th>
                  <th className="py-1 text-right">Valor</th>
                </tr>
              </thead>
              <tbody>
                {receptions.map((line) => (
                  <tr key={line.id} className="border-t border-gray-100">
                    <td className="py-1 pr-2">{line.guideNumber || `#${line.id}`}</td>
                    <td className="py-1 pr-2 whitespace-nowrap">{formatDay(String(line.receptionDate ?? '').slice(0, 10))}</td>
                    <td className="py-1 pr-2 text-right">{formatKg(line.paddyKg)}</td>
                    <td className="py-1 text-right whitespace-nowrap">{formatMoney(line.paddySubTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {advances.length > 0 && (
          <div>
            <h3 className="mb-1 font-semibold">Anticipos descontados ({advances.length})</h3>
            <table className="w-full text-left">
              <thead className="text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-1 pr-2">Fecha</th>
                  <th className="py-1 pr-2 text-right">Monto</th>
                  <th className="py-1 pr-2 text-right">Días</th>
                  <th className="py-1 text-right">Interés</th>
                </tr>
              </thead>
              <tbody>
                {advances.map((line) => (
                  <tr key={line.id} className="border-t border-gray-100">
                    <td className="py-1 pr-2 whitespace-nowrap">{formatDay(String(line.issueDate ?? '').slice(0, 10))}</td>
                    <td className="py-1 pr-2 text-right whitespace-nowrap">{formatMoney(line.amount)}</td>
                    <td className="py-1 pr-2 text-right">{line.totalDays}</td>
                    <td className="py-1 text-right whitespace-nowrap">{formatMoney(line.accumulatedInterest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.notes && (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-gray-600">
            <span className="font-semibold">Notas:</span> {data.notes}
          </p>
        )}

        <Link href="/paddy/finances/settlements" className="inline-block text-sky-700 hover:underline">
          Ir a Liquidaciones →
        </Link>
      </div>

      <div className="hidden">
        <div ref={printRef}>{full && <SettlementToPrint settlement={full} />}</div>
      </div>
    </section>
  );
}
