import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { PrintButton } from "./verify-actions";
import { VerifyClient } from "./verify-client";

export const metadata = { title: "Verificación de consorcio" };

// La página pública del QR lee la API real (GET /api/verify/:pda) del lado del
// cliente: es una ruta pública sin sesión y los datos cambian con cada tx.
export const instant = false;

export default function VerifyPage({ params }: PageProps<"/verify/[pda]">) {
  return (
    <div className="min-h-screen print:bg-white print:text-stone-900 print:[--action:#8a6a2f] print:[--background:#ffffff] print:[--border:#d6d3d1] print:[--card:#ffffff] print:[--cream:#1c1917] print:[--foreground:#1c1917] print:[--gold:#8a6a2f] print:[--input:#d6d3d1] print:[--muted:#f5f5f4] print:[--muted-foreground:#57534e] print:[--bad:#b91c1c] print:[--ok:#15803d] print:[--secondary:#f5f5f4] print:[--track:#e7e5e4]">
      <style>{`@media print {
        body { background: #fff !important; background-image: none !important; }
        .glass { box-shadow: none !important; }
      }`}</style>
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pt-6 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="Ir al inicio">
            <Logo />
          </Link>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Verificación pública · Solana Devnet
          </span>
        </div>
        <PrintButton />
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-16 sm:px-6">
        <Suspense fallback={<VerifySkeleton />}>
          <VerifyContent params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function VerifyContent({
  params,
}: {
  params: PageProps<"/verify/[pda]">["params"];
}) {
  const { pda } = await params;
  return <VerifyClient pda={pda} />;
}

function VerifySkeleton() {
  return (
    <div
      className="flex animate-pulse flex-col gap-4"
      aria-busy="true"
      aria-label="Verificando contra Solana"
    >
      <div className="glass h-40 rounded-2xl" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass h-64 rounded-2xl md:col-span-2" />
        <div className="glass h-64 rounded-2xl" />
      </div>
      <div className="glass h-52 rounded-2xl" />
    </div>
  );
}
