'use client';

import React, { useCallback, useState } from 'react';
import Link from 'next/link';
import Alert from '@/shared/components/ui/Alert/Alert';
import { useTmsSerialPort } from '@/components/layout/TmsAppLayout';
import { useDispatchWeighingPage } from '@/providers/DispatchWeighingPageProvider';
import { TruckDispatchForm } from '@/components/weighing/TruckDispatchForm';
import { DispatchTruckList } from '@/components/weighing/DispatchTruckList';
import DialogToPrint from '@/shared/components/ui/Dialog/DialogToPrint';
import type { TruckDispatch } from '@/actions/truckDispatchActions';
import { TruckWeighingTicketToPrint } from '@/components/weighing/TruckWeighingTicketToPrint';

export const DespachoWeighingClient: React.FC = () => {
  const {
    dispatches,
    selectedDispatchId,
    error,
    selectDispatch,
    clearError,
    loadDispatchesToday,
  } = useDispatchWeighingPage();
  const { isConnected: serialConnected, lastWeight } = useTmsSerialPort();

  const [printOpen, setPrintOpen] = useState(false);
  const [printDispatch, setPrintDispatch] = useState<TruckDispatch | null>(null);

  const selected =
    dispatches.find((d) => d.id === selectedDispatchId) ?? null;
  const formMode = selectedDispatchId ? 'gross' : 'create';

  const closePrint = useCallback(() => {
    setPrintOpen(false);
    setPrintDispatch(null);
  }, []);

  return (
    <main className="flex-1 p-6 overflow-hidden">
      {error && (
        <Alert variant="error" className="mb-4">
          {error}
          <button type="button" onClick={clearError} className="ml-2 underline text-sm">
            Cerrar
          </button>
        </Alert>
      )}

      <header className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <h1 className="text-2xl font-bold text-foreground tracking-tight">Despacho de carga</h1>
        <Link
          href="/despachos/lista"
          className="btn-text cursor-pointer px-4 py-2 text-sm inline-flex items-center justify-center rounded-md"
        >
          Lista de despachos
        </Link>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[calc(100vh-220px)]">
        <div className="lg:col-span-1 overflow-auto">
          <TruckDispatchForm
            mode={formMode as 'create' | 'gross'}
            selected={selected}
            serialWeight={lastWeight}
            isSerialConnected={serialConnected}
            onCancel={() => selectDispatch(null)}
            onGrossFinalized={(final) => {
              const fromList = dispatches.find((d) => d.id === final.id) ?? null;
              setPrintDispatch({
                ...final,
                producer: final.producer ?? fromList?.producer,
              });
              setPrintOpen(true);
              void loadDispatchesToday();
            }}
          />
        </div>
        <div className="lg:col-span-1 overflow-auto">
          <DispatchTruckList
            dispatches={dispatches}
            selectedId={selectedDispatchId}
            onSelect={(id) => selectDispatch(id)}
          />
        </div>
      </div>

      <DialogToPrint
        open={printOpen && !!printDispatch}
        onClose={closePrint}
        title={
          printDispatch
            ? `Ticket de pesaje — Folio Nº ${printDispatch.id.toLocaleString('es-CL')}`
            : 'Ticket de pesaje'
        }
        printLabel="Imprimir"
        closeLabel="Cerrar"
        size="xl"
        scroll="paper"
      >
        {printDispatch ? (
          <TruckWeighingTicketToPrint truck={printDispatch} variant="dispatch" />
        ) : null}
      </DialogToPrint>
    </main>
  );
};
