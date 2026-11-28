import { BadgeCheck, CircleAlert, CircleCheck, Clock, FileWarning } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { Logo } from "@/components/brand/logo";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatusBadge } from "@/components/brand/status-badge";
import { RadialTicks } from "@/components/charts/radial-ticks";
import { bpsToPct, formatUsdc, memberColor, shortHash } from "@/lib/format";
import { DEMO_VERIFY_PDA, getVerifyMock } from "@/shared/mocks/verify";
import { HashVerifier } from "./hash-verifier";
import { PrintButton, ReconciledAgo } from "./verify-actions";

export const metadata = { title: "Verificación de consorcio" };

// Página pública del QR (issue #25). Ver docs/specs/frontend/landing.md §3.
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
  // TODO(api|chain): GET /api/verify/:pda (datos públicos) + lecturas del RPC
  // para el saldo del vault y las attestations (landing.md §3).
  const d = getVerifyMock(pda);
  if (!d) return <NotFound pda={pda} />;

  const localBps = d.members
    .filter((m) => m.isLocalJujuy)
    .reduce((a, m) => a + m.bps, 0);
  const fundedPct = Math.round((d.vaultBalance / d.fundRequired) * 100);

  return (
    <div className="flex flex-col gap-4">
      <section className="glass reveal rounded-2xl p-5 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Certificado de consorcio verificable
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-medium tracking-tight text-balance">
                {d.name}
              </h1>
              <StatusBadge status={d.status} />
            </div>
            <p className="text-sm text-muted-foreground">{d.tender}</p>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <ReconciledAgo at={d.lastReconciledAt} />
            <HashChip value={d.consortiumPda} label="PDA" />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-sm">
          <OnchainLink value={d.consortiumPda}>
            Cuenta del consorcio
          </OnchainLink>
          <OnchainLink value={d.vaultAddress}>Fund vault</OnchainLink>
          <OnchainLink kind="tx" value={d.txs.create}>
            Creación
          </OnchainLink>
          {d.txs.seal && (
            <OnchainLink kind="tx" value={d.txs.seal}>
              Sellado
            </OnchainLink>
          )}
          {d.txs.outcome && (
            <OnchainLink kind="tx" value={d.txs.outcome}>
              {d.status === "AWARDED" ? "Adjudicación" : "Resultado"}
            </OnchainLink>
          )}
          {d.txs.refund && (
            <OnchainLink kind="tx" value={d.txs.refund}>
              Reembolso
            </OnchainLink>
          )}
          {d.txs.lastDistribution && (
            <OnchainLink kind="tx" value={d.txs.lastDistribution}>
              Último reparto
            </OnchainLink>
          )}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <section
          className="glass reveal rounded-2xl p-5 md:col-span-2 md:p-6 print:break-inside-avoid"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Socios · firma y attestation
          </h2>
          <ul className="divide-y divide-border">
            {d.members.map((m, i) => (
              <li
                key={m.wallet}
                className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-3 first:pt-0 last:pb-0"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: memberColor(i) }}
                  aria-hidden
                />
                <div className="flex w-full min-w-0 flex-col sm:w-auto sm:flex-1">
                  <span className="truncate">{m.legalName}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {shortHash(m.wallet)}
                  </span>
                </div>
                <span className="tabular w-12 text-right text-sm text-muted-foreground">
                  {bpsToPct(m.bps)}
                </span>
                {m.signedFunded ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ok">
                    <CircleCheck className="size-3.5" aria-hidden />
                    Firmó y fondeó
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs text-gold">
                    <Clock className="size-3.5" aria-hidden />
                    Pendiente de firma
                  </span>
                )}
                {m.isLocalJujuy && (
                  <span className="rounded bg-gold/15 px-1.5 py-0.5 text-[10px] font-medium text-gold">
                    Local Jujuy
                  </span>
                )}
                <span
                  className="text-xs text-muted-foreground"
                  title={`Attestation ${m.attestationPda}`}
                >
                  {m.attestationActive
                    ? "Attestation vigente"
                    : "Attestation vencida"}{" "}
                  · {new Date(m.attestationExpiresAt).toLocaleDateString("es-AR")}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="glass reveal flex flex-col rounded-2xl p-5 md:p-6 print:break-inside-avoid"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Cupo local · Dec. 290/24
          </h2>
          <RadialTicks
            valueBps={localBps}
            thresholdBps={d.requiredLocalBps}
            label="Participación local"
          />
          {localBps >= d.requiredLocalBps ? (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-ok">
              <CircleCheck className="size-3.5 shrink-0" aria-hidden />
              {bpsToPct(localBps)} ≥ {bpsToPct(d.requiredLocalBps)} exigido por
              el pliego
            </p>
          ) : (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-bad">
              <CircleAlert className="size-3.5 shrink-0" aria-hidden />
              {bpsToPct(localBps)} {"<"} {bpsToPct(d.requiredLocalBps)} exigido
              por el pliego
            </p>
          )}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section
          className="glass reveal flex flex-col rounded-2xl p-5 md:p-6 print:break-inside-avoid"
          style={{ "--i": 3 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Fondo Común · en escrow
          </h2>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-light tracking-tight">
              {formatUsdc(d.vaultBalance)}
            </span>
            <span className="text-sm text-muted-foreground">
              de {formatUsdc(d.fundRequired)} requeridos
            </span>
          </div>
          <div
            className="mt-3 h-2 overflow-hidden rounded-full bg-track"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fundedPct}
            aria-label="Fondo Común depositado"
          >
            <div
              className="h-full rounded-full bg-cream"
              style={{ width: `${fundedPct}%` }}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {d.status === "REFUNDED"
              ? "Vault vacío: los depósitos se devolvieron a los socios."
              : "Saldo real del vault, leído del RPC."}
          </p>
          <p className="mt-auto pt-3">
            <OnchainLink value={d.vaultAddress}>Ver vault</OnchainLink>
          </p>
        </section>

        <section
          className="glass reveal rounded-2xl p-5 md:col-span-2 md:p-6 print:break-inside-avoid"
          style={{ "--i": 4 } as React.CSSProperties}
        >
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <h2 className="text-[15px] font-medium">Contrato de la UTE</h2>
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">
                  SHA-256 registrado on-chain
                </span>
                <code className="font-mono text-xs break-all text-foreground/90">
                  {d.contractHash}
                </code>
                <span>
                  <HashChip value={d.contractHash} label="Copiar" />
                </span>
              </div>
              <div className="flex flex-col gap-1.5 border-t border-border pt-4">
                <span className="text-xs text-muted-foreground">
                  Garantía de Oferta
                </span>
                <p className="flex items-center gap-2 text-sm">
                  <BadgeCheck
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                  />
                  Póliza {d.policyNumber}
                </p>
                <p className="text-xs text-muted-foreground">
                  Dato informado — no custodiado por la plataforma.
                </p>
              </div>
            </div>
            <HashVerifier
              expectedHash={d.contractHash}
              exampleFile={d.contractFile}
            />
          </div>
        </section>
      </div>

      <footer
        className="reveal flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-1 text-xs text-muted-foreground"
        style={{ "--i": 5 } as React.CSSProperties}
      >
        <p>
          Verificación pública · los datos sensibles (CUIT completo, documentos)
          no se exponen. Reconciliación BD ↔ cadena: {d.mismatches}{" "}
          discrepancias.
        </p>
        <p>Consorcios Mineros B2B · demo Devnet</p>
      </footer>
    </div>
  );
}

function NotFound({ pda }: { pda: string }) {
  return (
    <div className="glass reveal mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl p-8 text-center">
      <FileWarning className="size-7 text-gold" aria-hidden />
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-medium">Consorcio no encontrado</h1>
        <p className="text-sm text-muted-foreground">
          Este PDA no corresponde a un consorcio registrado en la demo.
        </p>
        <p className="mt-1 font-mono text-xs break-all text-muted-foreground">
          {pda}
        </p>
      </div>
      <Link
        href={`/verify/${DEMO_VERIFY_PDA}`}
        className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track"
      >
        Ver el consorcio de ejemplo
      </Link>
    </div>
  );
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
