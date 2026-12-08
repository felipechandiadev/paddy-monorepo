'use server';

import { seasonRequest } from './season-request';

export async function updateSeason(id: string, data: {
  name: string;
  year: number;
  startDate: string;
  endDate: string;
  isActive?: boolean;
}) {
  return seasonRequest('PUT', `/${id}`, 'Error al actualizar temporada', data);
}
