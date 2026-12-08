'use server';

import { seasonRequest } from './season-request';

export async function deleteSeason(id: string) {
  return seasonRequest('DELETE', `/${id}`, 'Error al eliminar temporada');
}
