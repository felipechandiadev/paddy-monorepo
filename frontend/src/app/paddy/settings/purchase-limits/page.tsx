import type { Metadata } from 'next';
import PurchaseLimitsPage from '@/features/purchase-limits/components/PurchaseLimitsPage';
import { fetchSeasons } from '@/features/seasons';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Límites de compra - Paddy',
  description: 'Límite de compra por productor y temporada',
};

export default async function PurchaseLimitsRoute() {
  const result = await fetchSeasons();
  const seasons = result.success ? (result.data ?? []) : [];

  return (
    <div className="px-6 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-primary mb-2">Límites de compra</h1>
        <p className="text-neutral-600">
          Límite opcional por productor y temporada. Al superarlo se avisa, no se bloquea.
        </p>
      </div>

      <PurchaseLimitsPage seasons={seasons} />
    </div>
  );
}
