'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth.config';
import type {
  ActionResult,
  BulkApplyRow,
  BulkLastBatch,
  BulkPreview,
  BulkRule,
  EvaluateInput,
  LimitAmounts,
  LimitEvaluation,
  LimitOverview,
  LimitSettings,
  LimitStatus,
  ProducerLimit,
  SeasonTotal,
  TotalSuggestion,
} from '../types';

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<ActionResult<T>> {
  try {
    const session = await getServerSession(authOptions);
    const token = (session?.user as { accessToken?: string } | undefined)?.accessToken;
    if (!token) {
      return { success: false, error: 'Tu sesión expiró' };
    }

    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/purchase-limits${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = Array.isArray(payload?.message) ? payload.message[0] : payload?.message;
      return { success: false, error: message || 'No se pudo completar la operación' };
    }

    return { success: true, data: payload?.data ?? payload };
  } catch (error) {
    console.error('Error en límites de compra:', error);
    return { success: false, error: 'No se pudo completar la operación' };
  }
}

export async function fetchLimitOverview(seasonId: number) {
  return request<LimitOverview>(`?seasonId=${Number(seasonId)}`);
}

export async function fetchProducerLimit(seasonId: number, producerId: number) {
  return request<ProducerLimit>(`/${Number(seasonId)}/${Number(producerId)}`);
}

export async function fetchLimitStatus(seasonId?: number) {
  return request<LimitStatus>(`/status${seasonId ? `?seasonId=${Number(seasonId)}` : ''}`);
}

export async function evaluatePurchaseLimit(input: EvaluateInput) {
  const query = new URLSearchParams({
    producerId: String(input.producerId),
    kg: String(Math.max(0, input.kg)),
    price: String(Math.max(0, input.price)),
  });
  if (input.excludeReceptionId) {
    query.set('excludeReceptionId', String(input.excludeReceptionId));
  }
  return request<LimitEvaluation>(`/evaluate?${query}`);
}

export async function savePurchaseLimit(seasonId: number, producerId: number, limits: LimitAmounts) {
  return request(`/${Number(seasonId)}/${Number(producerId)}`, 'PUT', {
    kgAmount: limits.kgAmount,
    clpAmount: limits.clpAmount,
  });
}

export async function removePurchaseLimit(seasonId: number, producerId: number) {
  return request(`/${Number(seasonId)}/${Number(producerId)}`, 'DELETE');
}

export async function saveLimitSettings(settings: LimitSettings) {
  return request<LimitSettings>('/settings', 'PUT', {
    warningPct: settings.warningPct,
    dangerPct: settings.dangerPct,
  });
}

export async function copyPurchaseLimits(seasonId: number, fromSeasonId: number) {
  return request<{ copied: number }>(`/${Number(seasonId)}/copy`, 'POST', { fromSeasonId });
}

export async function previewBulkLimits(seasonId: number, rule: BulkRule) {
  return request<BulkPreview>(`/${Number(seasonId)}/bulk/preview`, 'POST', rule);
}

export async function applyBulkLimits(
  seasonId: number,
  replaceExisting: boolean,
  rows: BulkApplyRow[],
) {
  return request<{ applied: number; skipped: number; batchId: number | null }>(
    `/${Number(seasonId)}/bulk/apply`,
    'POST',
    { replaceExisting, rows },
  );
}

export async function fetchLastBulk(seasonId: number) {
  return request<BulkLastBatch | null>(`/${Number(seasonId)}/bulk/last`);
}

export async function undoBulkLimits(seasonId: number) {
  return request<{ restored: number }>(`/${Number(seasonId)}/bulk/undo`, 'POST');
}

export async function fetchSeasonTotal(seasonId: number) {
  return request<SeasonTotal>(`/${Number(seasonId)}/total`);
}

export async function saveSeasonTotal(
  seasonId: number,
  totals: { totalLimitKg: number | null; totalLimitClp: number | null },
) {
  return request<SeasonTotal>(`/${Number(seasonId)}/total`, 'PUT', totals);
}

export async function suggestSeasonTotal(seasonId: number, baseSeasonId: number, adjustPct: number) {
  const query = new URLSearchParams({ baseSeasonId: String(baseSeasonId), adjustPct: String(adjustPct) });
  return request<TotalSuggestion>(`/${Number(seasonId)}/total/suggestion?${query}`);
}
