'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth.config';
import type { EvaluationResult, EvaluationScope } from '../types';

export async function fetchAdvancesEvaluation(
  scope: EvaluationScope,
  ageRange?: { fromDays: number; toDays: number | null },
): Promise<EvaluationResult> {
  try {
    const session = await getServerSession(authOptions);
    const token = (session?.user as { accessToken?: string } | undefined)?.accessToken;
    if (!token) {
      return { success: false, error: 'Tu sesión expiró' };
    }

    const params = new URLSearchParams(
      scope === 'historico' ? { historico: 'true' } : { seasonId: String(Number(scope)) },
    );
    if (ageRange) {
      params.set('minAge', String(ageRange.fromDays));
      if (ageRange.toDays !== null) params.set('maxAge', String(ageRange.toDays));
    }

    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/analytics/advances/evaluation?${params}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
    );
    if (!response.ok) {
      return { success: false, error: 'No se pudo cargar la evaluación' };
    }

    const payload = await response.json();
    return { success: true, data: payload?.data ?? payload };
  } catch (error) {
    console.error('Error fetching advances evaluation:', error);
    return { success: false, error: 'No se pudo cargar la evaluación' };
  }
}
