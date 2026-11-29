"use client";

import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

/**
 * `true` si el usuario pide menos movimiento. Reactivo (cambia en vivo si cambia la preferencia).
 * En el servidor devuelve `false`; las variantes cargan con `ssr: false`, así que no hay mismatch.
 *
 * Regla del brief: con reduced motion, los cubos quedan estáticos en el estado final de cada
 * sección y la cámara no interpola (saltá de pose en pose, no animes entre ellas).
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/** Lectura puntual, fuera de React (p. ej. dentro de un `useFrame` o al crear un timeline de GSAP). */
export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia(QUERY).matches;
}
