'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth.config';
import type {
  ActionResult,
  EvaluateInput,
  Limit,
  LimitEvaluation,
  LimitOverview,
  LimitSettings,
  ProducerLimit,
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

export async function savePurchaseLimit(seasonId: number, producerId: number, limit: Limit) {
  return request(`/${Number(seasonId)}/${Number(producerId)}`, 'PUT', limit);
}

export async function removePurchaseLimit(seasonId: number, producerId: number) {
  return request(`/${Number(seasonId)}/${Number(producerId)}`, 'DELETE');
}

export async function saveLimitSettings(settings: LimitSettings) {
  return request<LimitSettings>('/settings', 'PUT', {
    warningPct: settings.warningPct,
    dangerPct: settings.dangerPct,
    defaultUnit: settings.defaultUnit,
  });
}

export async function copyPurchaseLimits(seasonId: number, fromSeasonId: number) {
  return request<{ copied: number }>(`/${Number(seasonId)}/copy`, 'POST', { fromSeasonId });
}
