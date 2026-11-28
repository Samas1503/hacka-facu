import { Suspense } from "react";

// Página pública del QR (issue #25). Ver docs/specs/frontend/landing.md §3.
export default function VerifyPage({ params }: PageProps<"/verify/[pda]">) {
  return (
    <main className="p-8">
      <Suspense fallback={<p>Verificando contra Solana…</p>}>
        <VerifyContent params={params} />
      </Suspense>
    </main>
  );
}

async function VerifyContent({ params }: { params: PageProps<"/verify/[pda]">["params"] }) {
  const { pda } = await params;
  return <p>Verificación del consorcio {pda}: pendiente</p>;
}
