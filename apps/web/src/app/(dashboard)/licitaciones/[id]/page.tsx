import type { Metadata } from "next";
import { Suspense } from "react";
import { TenderDetailClient } from "./tender-detail";

export const metadata: Metadata = { title: "Pliego" };

// El id puede ser un pliego cargado en la sesión (UUID nuevo): la ruta se
// renderiza en request, no en el shell estático compartido.
export const instant = false;

export default function LicitacionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-6xl flex-col gap-4">
          <div className="glass h-36 animate-pulse rounded-2xl" />
          <div className="glass h-72 animate-pulse rounded-2xl" />
        </div>
      }
    >
      <TenderDetail params={params} />
    </Suspense>
  );
}

async function TenderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TenderDetailClient id={id} />;
}
