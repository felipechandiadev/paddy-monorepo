import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth.config';
import { revalidatePath } from 'next/cache';

// Solo servidor: el navegador no puede llegar a la API por localhost.
const API_URL = process.env.BACKEND_API_URL || 'http://localhost:3000/api/v1';

export type SeasonActionResult = { success: true } | { success: false; error: string };

export async function seasonRequest(
  method: 'POST' | 'PUT' | 'DELETE',
  path: string,
  fallbackError: string,
  data?: unknown,
): Promise<SeasonActionResult> {
  const session = await getServerSession(authOptions);

  if (!session?.user?.accessToken) {
    return { success: false, error: 'No autorizado' };
  }

  try {
    const response = await fetch(`${API_URL}/configuration/seasons${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.user.accessToken}`,
      },
      body: data ? JSON.stringify(data) : undefined,
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
      return { success: false, error: message || fallbackError };
    }
  } catch (error) {
    console.error(fallbackError, error);
    return { success: false, error: fallbackError };
  }

  revalidatePath('/paddy/settings/seasons');
  return { success: true };
}
