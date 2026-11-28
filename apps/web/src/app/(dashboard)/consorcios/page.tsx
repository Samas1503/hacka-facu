import { Suspense } from "react";
import { ConsorciosClient } from "./consorcios-client";

export const metadata = { title: "Consorcios" };

// Lista real de la API: depende de la sesión SIWS del cliente.
export const instant = false;

export default function ConsorciosPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl"><div className="glass h-64 animate-pulse rounded-2xl" /></div>}>
      <ConsorciosClient />
    </Suspense>
  );
}
