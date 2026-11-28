import { Suspense } from "react";
import { DetailLoader } from "./detail-loader";

// La ruta es dinámica: el detalle real depende de la sesión SIWS cliente.
export const instant = false;

export async function generateMetadata() {
  return { title: "Consorcio" };
}

export default function ConsortiumPage({
  params,
}: PageProps<"/consorcios/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl"><div className="glass h-64 animate-pulse rounded-2xl" /></div>}>
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/consorcios/[id]">["params"] }) {
  const { id } = await params;
  return <DetailLoader id={id} />;
}
