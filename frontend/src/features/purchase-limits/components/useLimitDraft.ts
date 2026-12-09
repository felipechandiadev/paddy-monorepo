import { useState } from 'react';
import type { LimitAmounts, Meters } from '../types';

const toDigits = (value?: number) => (value ? String(Math.round(value)) : '');
const toAmount = (digits: string) => (Number(digits) > 0 ? Number(digits) : null);

/** Los dos campos de límite mientras se editan. */
export function useLimitDraft({ kg, clp }: Meters) {
  const [kgDigits, setKg] = useState(toDigits(kg?.limit));
  const [clpDigits, setClp] = useState(toDigits(clp?.limit));
  const amounts: LimitAmounts = { kgAmount: toAmount(kgDigits), clpAmount: toAmount(clpDigits) };
  const changed = kgDigits !== toDigits(kg?.limit) || clpDigits !== toDigits(clp?.limit);
  const reset = () => {
    setKg(toDigits(kg?.limit));
    setClp(toDigits(clp?.limit));
  };

  return { kgDigits, setKg, clpDigits, setClp, amounts, changed, reset };
}
