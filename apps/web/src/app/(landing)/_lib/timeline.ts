"use client";

/**
 * Línea de tiempo de la landing, derivada del scroll nativo del documento.
 *
 * `s` es un número continuo: 0..1 = hero, 1..2 = paso 01, … 4..5 = paso 04, ≥5 = cierre.
 * El paso i "empieza" (s = i) cuando el borde superior de su sección toca la línea donde se
 * queda pegado su texto. Un solo rAF lee el scroll, suaviza y avisa a los suscriptores:
 * nada de esto pasa por estado de React.
 */

export interface Timeline {
  /** Valor crudo según el scroll. */
  raw: number;
  /** Valor suavizado (o cuantizado, con reduced motion). Es el que usan la escena y el HUD. */
  s: number;
  reduced: boolean;
  mobile: boolean;
  /** Dónde empieza el texto del hero, como fracción del alto de la ventana. */
  heroTop: number;
}

export const timeline: Timeline = { raw: 0, s: 0, reduced: false, mobile: false, heroTop: 0.55 };

type Listener = (tl: Timeline, dt: number) => void;

const listeners = new Set<Listener>();
let bounds: number[] = [];
let raf = 0;
let last = 0;
let cleanup: (() => void) | null = null;

function measure() {
  const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-tl]"));
  const vh = window.innerHeight;
  timeline.mobile = window.matchMedia("(max-width: 767px)").matches;
  timeline.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const stick = (timeline.mobile ? 0.56 : 0.3) * vh;
  const scrollY = window.scrollY;
  bounds = sections.map((el, i) => {
    const top = el.getBoundingClientRect().top + scrollY;
    return i === 0 ? 0 : top - stick;
  });
  const heroCopy = document.querySelector<HTMLElement>("[data-hero-fade]");
  if (heroCopy) timeline.heroTop = (heroCopy.getBoundingClientRect().top + scrollY) / vh;
  const lastEl = sections[sections.length - 1];
  if (lastEl) bounds.push(lastEl.getBoundingClientRect().bottom + scrollY);
}

function readRaw(): number {
  const y = window.scrollY;
  const n = bounds.length;
  if (n < 2) return 0;
  if (y <= bounds[0]) return 0;
  for (let i = 0; i < n - 1; i++) {
    if (y < bounds[i + 1]) return i + (y - bounds[i]) / Math.max(1, bounds[i + 1] - bounds[i]);
  }
  return n - 1;
}

/** Con reduced motion no hay interpolación: cada paso muestra su estado final. */
function quantize(raw: number): number {
  if (raw < 0.9) return 0;
  return Math.min(4, Math.floor(raw + 0.1)) + 0.8;
}

function frame(now: number) {
  const dt = Math.min(0.1, last ? (now - last) / 1000 : 0.016);
  last = now;
  timeline.raw = readRaw();
  if (timeline.reduced) {
    timeline.s = quantize(timeline.raw);
  } else {
    const k = 1 - Math.exp(-dt * 7);
    const next = timeline.s + (timeline.raw - timeline.s) * k;
    timeline.s = Math.abs(timeline.raw - next) < 0.0002 ? timeline.raw : next;
  }
  listeners.forEach((l) => l(timeline, dt));
  raf = requestAnimationFrame(frame);
}

function start() {
  measure();
  timeline.raw = readRaw();
  timeline.s = timeline.reduced ? quantize(timeline.raw) : timeline.raw;
  const onResize = () => measure();
  window.addEventListener("resize", onResize);
  const ro = new ResizeObserver(onResize);
  ro.observe(document.body);
  const mqs = ["(max-width: 767px)", "(prefers-reduced-motion: reduce)"].map((q) => window.matchMedia(q));
  mqs.forEach((mq) => mq.addEventListener("change", onResize));
  last = 0;
  raf = requestAnimationFrame(frame);
  cleanup = () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", onResize);
    ro.disconnect();
    mqs.forEach((mq) => mq.removeEventListener("change", onResize));
  };
}

/** Se suscribe al tick. El loop arranca con el primer suscriptor y se apaga con el último. */
export function subscribeTimeline(listener: Listener): () => void {
  listeners.add(listener);
  if (listeners.size === 1) start();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && cleanup) {
      cleanup();
      cleanup = null;
    }
  };
}

// ───────────────────────────── Helpers de curva ─────────────────────────────

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** 0 antes de `a`, 1 después de `b`, lineal en el medio. */
export const ramp = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

// ───────────────────────────── Guion (en unidades de `s`) ─────────────────────────────

export const CUES = {
  /** Paso 01: los 5 documentos entran entre estos dos valores; después queda verificada. */
  docs: [1.1, 1.58] as const,
  verified: 1.64,
  /** Paso 02: el resto del tablero se aplana y los socios viajan al bloque. */
  clear: [1.84, 2.04] as const,
  dockStart: 2.1,
  dockGap: 0.1,
  dockDur: 0.17,
  contract: 2.72,
  /** Paso 03, primer intento: firman 4 de 5. */
  signA: [3.06, 3.12, 3.18, 3.24] as const,
  signAOrder: [0, 1, 3, 4] as const,
  retract: [3.31, 3.38] as const,
  breakUp: [3.36, 3.45] as const,
  rejoin: [3.52, 3.6] as const,
  /** Segundo intento: firman los 5. */
  signB: [3.62, 3.66, 3.7, 3.74, 3.78] as const,
  sealed: 3.81,
  /** Paso 04. */
  payIn: [4.06, 4.3] as const,
  payOut: [4.34, 4.62] as const,
  bars: [4.5, 4.76] as const,
  settled: 4.76,
} as const;

export interface SignState {
  /** Firmas vigentes (0..5). */
  count: number;
  /** Por socio. */
  signed: boolean[];
  phase: "waiting" | "missing" | "refunded" | "retry" | "sealed";
}

export function signState(s: number): SignState {
  const signed = [false, false, false, false, false];
  if (s < CUES.retract[0]) {
    CUES.signA.forEach((t, i) => {
      if (s >= t) signed[CUES.signAOrder[i]] = true;
    });
    const count = signed.filter(Boolean).length;
    return { count, signed, phase: count === 4 && s > CUES.signA[3] + 0.03 ? "missing" : "waiting" };
  }
  if (s < CUES.signB[0]) return { count: 0, signed, phase: "refunded" };
  CUES.signB.forEach((t, i) => {
    if (s >= t) signed[i] = true;
  });
  const count = signed.filter(Boolean).length;
  return { count, signed, phase: s >= CUES.sealed ? "sealed" : "retry" };
}

/** Fracción dibujada del contorno de sellado (0..1). */
export function outlineFraction(s: number): number {
  const w = 0.045;
  if (s < CUES.signB[0]) {
    let f = 0;
    CUES.signA.forEach((t) => (f += easeOut(ramp(s, t, t + w)) / 5));
    return f * (1 - easeInOut(ramp(s, CUES.retract[0], CUES.retract[1])));
  }
  let f = 0;
  CUES.signB.forEach((t) => (f += easeOut(ramp(s, t, t + w)) / 5));
  return f;
}
