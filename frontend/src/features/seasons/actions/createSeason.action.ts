'use server';

import { seasonRequest } from './season-request';

export async function createSeason(data: {
  name: string;
  year: number;
  startDate: string;
  endDate: string;
}) {
  return seasonRequest('POST', '', 'Error al crear temporada', data);
}
