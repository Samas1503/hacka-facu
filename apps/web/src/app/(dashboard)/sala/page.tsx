import type { Metadata } from "next";
import { Suspense } from "react";
import { SalaClient } from "./sala-client";

export const metadata: Metadata = { title: "Sala de Armado" };

export default function SalaPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-[1500px] flex-col gap-4">
          <div className="glass h-28 animate-pulse rounded-2xl" />
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="glass h-130 animate-pulse rounded-2xl" />
            <div className="glass h-130 animate-pulse rounded-2xl" />
            <div className="glass h-130 animate-pulse rounded-2xl" />
          </div>
        </div>
      }
    >
      <SalaClient />
    </Suspense>
  );
}
