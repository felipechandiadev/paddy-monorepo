'use server';

import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth.config';
import type { DashboardScope, MetricsResult } from '../types';

export async function fetchDashboardMetrics(scope: DashboardScope): Promise<MetricsResult> {
  try {
    const session = await getServerSession(authOptions);
    const token = (session?.user as { accessToken?: string } | undefined)?.accessToken;
    if (!token) {
      return { success: false, error: 'Tu sesión expiró' };
    }

    const query = scope === 'historico' ? 'historico=true' : `seasonId=${Number(scope)}`;
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_API_URL}/analytics/dashboard-metrics?${query}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' },
    );
    if (!response.ok) {
      return { success: false, error: 'No se pudieron cargar los datos' };
    }

    const payload = await response.json();
    return { success: true, data: payload?.data ?? payload };
  } catch (error) {
    console.error('Error fetching dashboard metrics:', error);
    return { success: false, error: 'No se pudieron cargar los datos' };
  }
}
