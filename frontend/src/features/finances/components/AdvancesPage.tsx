'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AdvancesDataGrid from './AdvancesDataGrid';
import { Advance } from '../types/finances.types';
import Switch from '@/shared/components/ui/Switch/Switch';

interface AdvancesPageProps {
  initialAdvances: Advance[];
  initialTotalRows: number;
  hideAnnulled?: boolean;
}

const AdvancesPage: React.FC<AdvancesPageProps> = ({
  initialAdvances,
  initialTotalRows,
  hideAnnulled = false,
}) => {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleToggleHideAnnulled = (checked: boolean) => {
    const params = new URLSearchParams(searchParams.toString());
    if (!checked) {
      params.set('hideAnnulled', 'false');
    } else {
      params.delete('hideAnnulled');
    }
    router.push(`?${params.toString()}`);
  };

  const handleAdvanceCreate = React.useCallback((_created: Advance) => {
    router.refresh();
  }, [router]);

  const handleAdvanceUpdate = React.useCallback((_updated: Advance) => {
    router.refresh();
  }, [router]);

  const handleAdvanceDelete = React.useCallback((_deleted: Advance) => {
    router.refresh();
  }, [router]);

  const hideAnnulledSwitch = (
    <div className="flex items-center gap-3">
      <Link
        href="/paddy/finances/advances/evaluation"
        className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-100"
      >
        Evaluación
      </Link>
      <span className="text-sm text-neutral-600">Ocultar anulados</span>
      <Switch
        checked={hideAnnulled}
        onChange={handleToggleHideAnnulled}
      />
    </div>
  );

  return (
    <div className="w-full">
      <AdvancesDataGrid
        advances={initialAdvances}
        totalRows={initialTotalRows}
        onAdvanceUpdate={handleAdvanceUpdate}
        onAdvanceCreate={handleAdvanceCreate}
        onAdvanceDelete={handleAdvanceDelete}
        headerActions={hideAnnulledSwitch}
      />
    </div>
  );
};

export default AdvancesPage;
