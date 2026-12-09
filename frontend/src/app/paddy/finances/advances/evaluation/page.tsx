import { fetchAdvanceSeasonOptions } from '@/features/finances/actions/finances.action';
import AdvancesEvaluationPage from '@/features/advances-evaluation/components/AdvancesEvaluationPage';

export const dynamic = 'force-dynamic';

interface PageProps {
  searchParams: Promise<{ scope?: string }>;
}

export default async function AdvancesEvaluationRoute({ searchParams }: PageProps) {
  const { scope } = await searchParams;
  const seasons = await fetchAdvanceSeasonOptions();
  const requested = Number(scope);
  const initialScope =
    scope === 'historico'
      ? 'historico'
      : seasons.data.some((s) => s.id === requested)
        ? requested
        : undefined;

  return (
    <div className="p-6">
      <AdvancesEvaluationPage seasons={seasons.data} initialScope={initialScope} />
    </div>
  );
}
