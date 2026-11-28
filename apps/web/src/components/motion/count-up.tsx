"use client";

import { useEffect, useRef, useState } from "react";

/** Cuenta desde 0 hasta `value` con desaceleración exponencial. Sin animación si el usuario la reduce. */
export function CountUp({
  value,
  duration = 1100,
  delay = 250,
  decimals = 0,
  suffix = "",
}: {
  value: number;
  duration?: number;
  delay?: number;
  /** Props serializables (se usa desde Server Components): decimales fijos y sufijo. */
  decimals?: number;
  suffix?: string;
}) {
  const [n, setN] = useState(value);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      setN(value);
      return;
    }
    started.current = true;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const t0 = performance.now() + delay;
    const step = (t: number) => {
      const p = Math.min(Math.max((t - t0) / duration, 0), 1);
      const eased = p === 1 ? 1 : 1 - Math.pow(2, -10 * p);
      setN(value * eased);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration, delay]);

  return <>{`${n.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`}</>;
}
