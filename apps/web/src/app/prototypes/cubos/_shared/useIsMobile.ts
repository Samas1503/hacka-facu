"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(max-width: 767px)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * `true` por debajo de 768px. Regla del brief para mobile: ~20 cubos (`COMPANIES_MOBILE`),
 * DPR capado a 1.5 (`MAX_DPR_MOBILE`) y sin sombras en tiempo real.
 */
export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/** Para `<Canvas dpr={[1, isMobile ? MAX_DPR_MOBILE : MAX_DPR_DESKTOP]}>`. */
export const MAX_DPR_MOBILE = 1.5;
export const MAX_DPR_DESKTOP = 2;
