"use client";

import { BadgeCheck, CircleAlert, CircleCheck, Clock, FileWarning } from "lucide-react";
import Link from "next/link";
import { createSolanaRpc, devnet, address } from "@solana/kit";
import { HashChip } from "@/components/brand/hash-chip";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatusBadge } from "@/components/brand/status-badge";
import { RadialTicks } from "@/components/charts/radial-ticks";
import { apiFetch } from "@/lib/api-client";
import { microToUsdc } from "@/lib/api-adapters";
import { useApiQuery } from "@/lib/use-api-query";
import { bpsToPct, formatUsdc, memberColor, shortHash } from "@/lib/format";
import { VerifyResponse } from "@consorcios/shared/api/verify";
import { HashVerifier } from "./hash-verifier";
import { ReconciledAgo } from "./verify-actions";

const REQUIRED_LOCAL_BPS_FALLBACK = 3000;

/** Lee el saldo real del vault (token account) desde el RPC de Devnet. */
async function readVaultBalance(fundVault: string): Promise<number | null> {
  try {
    const rpc = createSolanaRpc(
      devnet(process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com"),
    );
    const res = await rpc
      .getTokenAccountBalance(address(fundVault), { commitment: "confirmed" })
      .send();
    return Number(res.value.uiAmountString ?? "0");
  } catch {
    return null;
  }
}

const TX_LABEL: Record<string, string> = {
  CREATE_CONSORTIUM: "Creación",
  SET_OUTCOME: "Resultado",
  REFUND_EXPIRED: "Reembolso",
  RELEASE_FUND: "Liberación del fondo",
  DISTRIBUTE_PAYMENT: "Último reparto",
  SIGN_AND_FUND: "Firma y fondeo",
  WITHDRAW: "Retiro",
};

export function VerifyClient({ pda }: { pda: string }) {
  const q = useApiQuery(`verify:${pda}`, () =>
    apiFetch(`/api/verify/${encodeURIComponent(pda)}`, VerifyResponse),
  );

  const fundVault = q.data?.fundVault ?? null;
  const vault = useApiQuery(`vault:${fundVault ?? "none"}`, () =>
    fundVault ? readVaultBalance(fundVault) : Promise.resolve(null),
  );

  if (q.loading) {
    return <VerifySkeleton />;
  }

  if (q.error || !q.data) {
    return <NotFound pda={pda} />;
  }

  const d = q.data;
  const localBps = d.members
    .filter((m) => m.isLocalJujuy)
    .reduce((a, m) => a + m.shareBps, 0);
  const requiredLocalBps = REQUIRED_LOCAL_BPS_FALLBACK;
  const depositedTotal = d.members.reduce((a, m) => a + microToUsdc(m.deposited), 0);
  const fundRequired = microToUsdc(d.fundTotal);
  // Saldo real del vault leído del RPC; si el RPC falla, la suma de depósitos confirmados.
  const vaultBalance =
    d.status === "REFUNDED" || d.status === "CLOSED"
      ? (vault.data ?? 0)
      : (vault.data ?? depositedTotal);
  const fundedPct =
    fundRequired > 0 ? Math.min(100, Math.round((vaultBalance / fundRequired) * 100)) : 0;

  const createTx = d.txs.find((t) => t.kind === "CREATE_CONSORTIUM");
  const outcomeTx = d.txs.find((t) => t.kind === "SET_OUTCOME");
  const refundTx = d.txs.find((t) => t.kind === "REFUND_EXPIRED");
  const distributions = d.txs.filter((t) => t.kind === "DISTRIBUTE_PAYMENT");
  const lastDistribution = distributions.at(-1);

  return (
    <div className="flex flex-col gap-4">
      <section className="glass reveal rounded-xs p-5 md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium tracking-[0.12em] text-muted-foreground uppercase">
              Certificado de consorcio verificable
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em] text-balance">
                {d.name}
              </h1>
              <StatusBadge status={d.status} />
            </div>
            <p className="text-sm text-muted-foreground">
              {d.tenderTitle ?? "Pliego no disponible"}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 lg:items-end">
            <ReconciledAgo at={d.lastReconciledAt ?? new Date().toISOString()} />
            <HashChip value={d.consortiumPda} label="PDA" />
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-sm">
          <OnchainLink value={d.consortiumPda}>
            Cuenta del consorcio
          </OnchainLink>
          {d.fundVault && <OnchainLink value={d.fundVault}>Fund vault</OnchainLink>}
          {createTx && (
            <OnchainLink kind="tx" value={createTx.signature}>
              Creación
            </OnchainLink>
          )}
          {outcomeTx && (
            <OnchainLink kind="tx" value={outcomeTx.signature}>
              {d.status === "AWARDED" ? "Adjudicación" : "Resultado"}
            </OnchainLink>
          )}
          {refundTx && (
            <OnchainLink kind="tx" value={refundTx.signature}>
              Reembolso
            </OnchainLink>
          )}
          {lastDistribution && (
            <OnchainLink kind="tx" value={lastDistribution.signature}>
              Último reparto
            </OnchainLink>
          )}
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <section
          className="glass reveal rounded-xs p-5 md:col-span-2 md:p-6 print:break-inside-avoid"
          style={{ "--i": 1 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Socios · firma y depósito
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
                  <span className="truncate">{m.legalName ?? "Empresa"}</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {shortHash(m.wallet)}
                    {m.cuitMasked ? ` · ${m.cuitMasked}` : ""}
                  </span>
                </div>
                <span className="tabular w-12 text-right text-sm text-muted-foreground">
                  {bpsToPct(m.shareBps)}
                </span>
                {m.signed ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ok">
                    <CircleCheck className="size-3.5" aria-hidden />
                    Firmó y depositó {formatUsdc(microToUsdc(m.deposited), true)}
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
              </li>
            ))}
          </ul>
        </section>

        <section
          className="glass reveal flex flex-col rounded-xs p-5 md:p-6 print:break-inside-avoid"
          style={{ "--i": 2 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Cupo local · Dec. 290/24
          </h2>
          <RadialTicks
            valueBps={localBps}
            thresholdBps={requiredLocalBps}
            label="Participación local"
          />
          {localBps >= requiredLocalBps ? (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-ok">
              <CircleCheck className="size-3.5 shrink-0" aria-hidden />
              {bpsToPct(localBps)} ≥ {bpsToPct(requiredLocalBps)} exigido por
              el pliego
            </p>
          ) : (
            <p className="mt-4 flex items-center gap-1.5 text-xs text-bad">
              <CircleAlert className="size-3.5 shrink-0" aria-hidden />
              {bpsToPct(localBps)} {"<"} {bpsToPct(requiredLocalBps)} exigido
              por el pliego
            </p>
          )}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <section
          className="glass reveal flex flex-col rounded-xs p-5 md:p-6 print:break-inside-avoid"
          style={{ "--i": 3 } as React.CSSProperties}
        >
          <h2 className="mb-4 text-[15px] font-medium">
            Fondo Común · en escrow
          </h2>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl font-light tracking-tight">
              {formatUsdc(vaultBalance)}
            </span>
            <span className="text-sm text-muted-foreground">
              de {formatUsdc(fundRequired)} requeridos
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
              : vault.data !== null
                ? "Saldo real del vault, leído del RPC."
                : "Suma de depósitos confirmados on-chain."}
          </p>
          {d.fundVault && (
            <p className="mt-auto pt-3">
              <OnchainLink value={d.fundVault}>Ver vault</OnchainLink>
            </p>
          )}
        </section>

        <section
          className="glass reveal rounded-xs p-5 md:col-span-2 md:p-6 print:break-inside-avoid"
          style={{ "--i": 4 } as React.CSSProperties}
        >
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              <h2 className="text-[15px] font-medium">Contrato de la UTE</h2>
              {d.contractHash ? (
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
              ) : (
                <p className="text-sm text-muted-foreground">
                  El contrato todavía no se registró on-chain.
                </p>
              )}
              {d.bidGuaranteePolicy && (
                <div className="flex flex-col gap-1.5 border-t border-border pt-4">
                  <span className="text-xs text-muted-foreground">
                    Garantía de Oferta
                  </span>
                  <p className="flex items-center gap-2 text-sm">
                    <BadgeCheck
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    Póliza {d.bidGuaranteePolicy.replace(/^Póliza\s*/, "")}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Dato informado — no custodiado por la plataforma.
                  </p>
                </div>
              )}
            </div>
            {d.contractHash ? (
              <HashVerifier expectedHash={d.contractHash} />
            ) : (
              <p className="flex items-center text-xs text-muted-foreground">
                Cuando el contrato quede registrado vas a poder verificar acá
                cualquier copia contra su hash on-chain.
              </p>
            )}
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
    <div className="glass reveal mx-auto flex max-w-lg flex-col items-center gap-4 rounded-xs p-8 text-center">
      <FileWarning className="size-7 text-gold" aria-hidden />
      <div className="flex flex-col gap-1.5">
        <h1 className="text-lg font-medium">Consorcio no encontrado</h1>
        <p className="text-sm text-muted-foreground">
          Este PDA no corresponde a un consorcio registrado.
        </p>
        <p className="mt-1 font-mono text-xs break-all text-muted-foreground">
          {pda}
        </p>
      </div>
      <Link
        href="/"
        className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track"
      >
        Ir al inicio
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
      <div className="glass h-40 rounded-xs" />
      <div className="grid gap-4 md:grid-cols-3">
        <div className="glass h-64 rounded-xs md:col-span-2" />
        <div className="glass h-64 rounded-xs" />
      </div>
      <div className="glass h-52 rounded-xs" />
    </div>
  );
}

export { TX_LABEL };
