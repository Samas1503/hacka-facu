"use client";

import { useEffect, useRef, type RefObject } from "react";

/**
 * Helpers de scroll NATIVO (contrato compartido: nada de drei <ScrollControls>).
 *
 * Los hooks devuelven refs, no estado: el valor se actualiza en cada scroll/resize sin
 * re-renderizar React. Leelos en `useFrame(() => { const p = progress.current; ... })`.
 */

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Remapea `x` de [a, b] a 0..1, con clamp. `range(p, 0.2, 0.6)` = sub-tramo de un progreso. */
export const range = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
/** Ease-out cúbico (entradas). */
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);
/** Ease-in-out cúbico (movimiento entre dos puntos en pantalla, p. ej. cámara). */
export const easeInOut = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
/**
 * Suavizado independiente del framerate, para seguir un target en `useFrame`:
 * `value = damp(value, target, 6, delta)`. Con reduced motion asigná el target directo.
 */
export const damp = (current: number, target: number, lambda: number, dt: number) =>
  lerp(current, target, 1 - Math.exp(-lambda * dt));

type Listener = () => void;
const listeners = new Set<Listener>();
let frame = 0;

function flush() {
  frame = 0;
  listeners.forEach((l) => l());
}
function schedule() {
  if (!frame) frame = requestAnimationFrame(flush);
}
/** Un solo par de listeners (scroll + resize) para todos los hooks, con throttle a rAF. */
function subscribe(l: Listener) {
  if (listeners.size === 0) {
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
  }
  listeners.add(l);
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };
}

/**
 * Progreso 0..1 de toda la página (scrollY / scroll máximo).
 *
 * @example
 * const page = usePageProgress();
 * useFrame(() => { camera.position.y = lerp(8, 2, page.current); });
 */
export function usePageProgress(): RefObject<number> {
  const progress = useRef(0);
  useEffect(() => {
    const update = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.current = max > 0 ? clamp01(window.scrollY / max) : 0;
    };
    update();
    return subscribe(update);
  }, []);
  return progress;
}

export type SectionProgressMode =
  /** 0 cuando el borde superior de la sección entra por abajo del viewport; 1 cuando su borde inferior sale por arriba. */
  | "cover"
  /** 0 cuando el top de la sección toca el top del viewport; 1 cuando su bottom toca el bottom. Para secciones altas (p. ej. 300vh) con contenido sticky. */
  | "pin";

/**
 * Progreso 0..1 de UNA sección. Devuelve `[ref, progress]`: poné `ref` en el <section>.
 *
 * @example
 * const [ref, p] = useSectionProgress<HTMLElement>("pin");
 * // <section ref={ref} style={{ height: "300vh" }}>…</section>
 * useFrame(() => { const t = range(p.current, 0.2, 0.8); ... });
 */
export function useSectionProgress<T extends HTMLElement = HTMLElement>(
  mode: SectionProgressMode = "cover",
): [RefObject<T | null>, RefObject<number>] {
  const ref = useRef<T | null>(null);
  const progress = useRef(0);
  useEffect(() => {
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (mode === "pin") {
        const travel = r.height - vh;
        progress.current = travel > 0 ? clamp01(-r.top / travel) : r.top <= 0 ? 1 : 0;
      } else {
        progress.current = clamp01((vh - r.top) / (vh + r.height));
      }
    };
    update();
    return subscribe(update);
  }, [mode]);
  return [ref, progress];
}

/**
 * Progreso continuo a través de varias secciones marcadas con `data-cubos-step`.
 * Devuelve un ref con un número 0..N-1 fraccionario: 0 = primera sección centrada en el viewport,
 * 1 = segunda centrada, 1.5 = a mitad de camino entre la segunda y la tercera.
 * Ideal para una sola escena con una pose por sección: `const i = Math.floor(s); const t = s - i`.
 *
 * @example
 * const [ref, step] = useStepProgress<HTMLDivElement>();
 * // <div ref={ref}><section data-cubos-step>…</section><section data-cubos-step>…</section></div>
 */
export function useStepProgress<T extends HTMLElement = HTMLElement>(): [
  RefObject<T | null>,
  RefObject<number>,
] {
  const ref = useRef<T | null>(null);
  const progress = useRef(0);
  useEffect(() => {
    const update = () => {
      const root = ref.current;
      if (!root) return;
      const els = root.querySelectorAll<HTMLElement>("[data-cubos-step]");
      if (els.length === 0) return;
      const mid = window.innerHeight / 2;
      let prev = 0;
      for (let i = 0; i < els.length; i++) {
        const r = els[i].getBoundingClientRect();
        const center = r.top + r.height / 2;
        if (center >= mid) {
          progress.current = i === 0 ? 0 : i - 1 + clamp01((mid - prev) / (center - prev));
          return;
        }
        prev = center;
      }
      progress.current = els.length - 1;
    };
    update();
    return subscribe(update);
  }, []);
  return [ref, progress];
}
