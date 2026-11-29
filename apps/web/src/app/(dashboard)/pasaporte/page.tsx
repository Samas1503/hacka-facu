import { Suspense } from "react";
import { PasaporteClient } from "./pasaporte-client";

export const metadata = { title: "Mi pasaporte" };

export const instant = false;

export default function PasaportePage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl"><div className="glass h-72 animate-pulse rounded-2xl" /></div>}>
      <PasaporteClient />
    </Suspense>
  );
}
