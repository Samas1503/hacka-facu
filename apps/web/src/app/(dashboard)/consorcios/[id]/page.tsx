import Link from "next/link";
import { Suspense } from "react";
import { ConsortiumDetail } from "@/components/consortium/consortium-detail";
import { getConsortium } from "@/shared/mocks/consorcios";

// La ruta es dinámica por mock: se salta la validación de "static shell"
// (el Header del layout usa usePathname() fuera de Suspense).
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/consorcios/[id]">) {
  const { id } = await params;
  return { title: getConsortium(id)?.name ?? "Consorcio" };
}

export default function ConsortiumPage({
  params,
}: PageProps<"/consorcios/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl">
          <div className="glass h-64 animate-pulse rounded-2xl" />
        </div>
      }
    >
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: { params: PageProps<"/consorcios/[id]">["params"] }) {
  const { id } = await params;
  const c = getConsortium(id);
  if (!c) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <section className="glass flex flex-col items-start gap-3 rounded-2xl p-5 md:p-6">
          <h1 className="text-xl font-medium tracking-tight">
            Este consorcio no existe
          </h1>
          <p className="text-sm text-muted-foreground">
            Revisá la URL o volvé a la lista de tus consorcios.
          </p>
          <Link
            href="/consorcios"
            className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium hover:bg-track"
          >
            Ver mis consorcios
          </Link>
        </section>
      </div>
    );
  }
  return <ConsortiumDetail initial={c} />;
}
