"use client";

import { useSyncExternalStore } from "react";

const subscribeNever = () => () => {};

/** true en el cliente después de montar (evita hydration mismatches con datos solo-cliente). */
export const useMounted = () =>
  useSyncExternalStore(subscribeNever, () => true, () => false);

/**
 * Timestamp actual con granularidad: el snapshot es estable dentro del
 * intervalo, así que no re-renderiza en cada tick. null en el servidor.
 */
export const useNow = (granularityMs = 60_000) =>
  useSyncExternalStore(
    subscribeNever,
    () => Math.floor(Date.now() / granularityMs) * granularityMs,
    () => null,
  );

/** Días restantes hasta `iso` (null en SSR). */
export function useDaysLeft(iso: string): number | null {
  const now = useNow(3_600_000);
  if (now === null) return null;
  return Math.ceil((new Date(iso).getTime() - now) / 86_400_000);
}
