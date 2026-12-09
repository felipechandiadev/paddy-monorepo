import type { LimitUnit } from './types';

const numberFormatter = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

export const formatQuantity = (value: number, unit: LimitUnit) =>
  unit === 'kg' ? `${numberFormatter.format(value)} kg` : `$${numberFormatter.format(value)}`;

export const formatPercent = (percent: number) =>
  // Sobre 100 nunca se redondea hacia 100, para no esconder el exceso
  `${percent > 100 ? Math.ceil(percent) : Math.floor(percent)}%`;
