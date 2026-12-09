import { fetchAdvanceSeasonOptions } from '@/features/finances/actions/finances.action';
import AdvancesEvaluationPage from '@/features/advances-evaluation/components/AdvancesEvaluationPage';

export const dynamic = 'force-dynamic';

export default async function AdvancesEvaluationRoute() {
  const seasons = await fetchAdvanceSeasonOptions();
  return (
    <div className="p-6">
      <AdvancesEvaluationPage seasons={seasons.data} />
    </div>
  );
}
