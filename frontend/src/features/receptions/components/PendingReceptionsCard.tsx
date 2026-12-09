'use client';

import DashboardCard from '@/features/dashboard/components/DashboardCard';
import { useOpenPendingReceptions } from './DashboardSlider';

interface Props {
  count: number;
  seasonId?: number;
  seasonLabel: string;
}

export default function PendingReceptionsCard({ count, seasonId, seasonLabel }: Props) {
  const openPending = useOpenPendingReceptions();

  return (
    <DashboardCard
      tone="operation"
      title="Recepciones por liquidar"
      value={`${new Intl.NumberFormat('es-CL').format(count)} pendientes`}
      supporting="Ver detalle →"
      onClick={() => openPending({ expectedCount: count, seasonId, seasonLabel })}
    />
  );
}
