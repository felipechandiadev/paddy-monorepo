/** Avisa a los semáforos en pantalla que los límites cambiaron. */
const listeners = new Set<() => void>();

export const subscribeToLimits = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export const notifyLimitsChanged = () => listeners.forEach((listener) => listener());
