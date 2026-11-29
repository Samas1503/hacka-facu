"use client";

import { useSyncExternalStore } from "react";

function mediaHook(query: string) {
  const subscribe = (onChange: () => void) => {
    const mq = window.matchMedia(query);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  };
  return () =>
    useSyncExternalStore(
      subscribe,
      () => window.matchMedia(query).matches,
      () => false,
    );
}

/** `true` por debajo de 768px: ~20 cubos y ficha como hoja inferior. */
export const useIsMobile = mediaHook("(max-width: 767px)");
