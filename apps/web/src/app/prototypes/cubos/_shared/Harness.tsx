"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import dynamic from "next/dynamic";
import { CompanySheet } from "./CompanySheet";
import { clearCompany, hoverCompany, selectCompany } from "./company-store";
import { Picker } from "./Picker";

function Loading() {
  return (
    <div className="cubos-loading" role="status">
      Cargando variante…
    </div>
  );
}

/** Orden = orden del picker (teclas 1, 2, 3 y `?v=`). */
const VARIANTS: { name: string; Component: ComponentType }[] = [
  { name: "Grilla", Component: dynamic(() => import("../_variants/grilla"), { ssr: false, loading: Loading }) },
  { name: "Constelación", Component: dynamic(() => import("../_variants/constelacion"), { ssr: false, loading: Loading }) },
  { name: "Torre", Component: dynamic(() => import("../_variants/torre"), { ssr: false, loading: Loading }) },
];
const NAMES = VARIANTS.map((v) => v.name);

function initialIndex(): number {
  const requested = parseInt(new URLSearchParams(window.location.search).get("v") ?? "", 10);
  return requested >= 1 && requested <= VARIANTS.length ? requested - 1 : 0;
}

/**
 * Harness del prototipo: una variante a la vez, a tamaño completo, + picker + ficha.
 * Este componente se carga solo en cliente (ver HarnessLoader), por eso puede leer
 * `window.location` en el estado inicial sin `useSearchParams` ni Suspense.
 */
export default function Harness() {
  // `run` cambia en cada switch/replay: es la key que re-monta la variante (re-corre entradas).
  const [{ active, run }, setState] = useState(() => ({ active: initialIndex(), run: 0 }));

  const reset = () => {
    clearCompany();
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  };

  const select = useCallback((index: number) => {
    if (index < 0 || index >= VARIANTS.length) return;
    const url = new URL(window.location.href);
    url.searchParams.set("v", String(index + 1));
    window.history.replaceState(null, "", url);
    reset();
    setState((s) => ({ active: index, run: s.run + 1 }));
  }, []);

  const replay = useCallback(() => {
    reset();
    setState((s) => ({ ...s, run: s.run + 1 }));
  }, []);

  // Gancho de depuración para scripts (Playwright): `window.__cubos.selectCompany("catering-altiplano")`.
  useEffect(() => {
    const w = window as typeof window & { __cubos?: unknown };
    w.__cubos = { selectCompany, hoverCompany, clearCompany };
    return () => {
      delete w.__cubos;
    };
  }, []);

  const Variant = VARIANTS[active].Component;

  return (
    <>
      <Variant key={`${active}-${run}`} />
      <CompanySheet />
      <Picker names={NAMES} active={active} onSelect={select} onReplay={replay} />
    </>
  );
}
