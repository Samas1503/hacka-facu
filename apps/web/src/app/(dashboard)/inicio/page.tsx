import { Suspense } from "react";
import { InicioClient } from "./inicio-client";

export const metadata = { title: "Inicio" };

// Dashboard real compuesto de /api/me, /api/consortia y pagos — depende de sesión.
export const instant = false;

export default function InicioPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl"><div className="glass h-72 animate-pulse rounded-2xl" /></div>}>
      <InicioClient />
    </Suspense>
  );
}
