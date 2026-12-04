"use client";

import { Popover } from "@base-ui/react/popover";
import { Droplets, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { createSolanaRpc, devnet, address } from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { OnchainLink } from "@/components/brand/onchain-link";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { getDemoWallet } from "@/lib/demo-wallets";
import { shortHash } from "@/lib/format";
import { useApiQuery } from "@/lib/use-api-query";
import { FaucetResponse } from "@consorcios/shared/api/devnet";
import { useRole } from "./role-context";

type Balances = { sol: number; usdc: number };

async function readBalances(wallet: string): Promise<Balances> {
  const rpc = createSolanaRpc(devnet(process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com"));
  const owner = address(wallet);
  const sol = await rpc.getBalance(owner, { commitment: "confirmed" }).send();
  let usdc = 0;
  const mint = process.env.NEXT_PUBLIC_USDC_MINT;
  if (mint) {
    try {
      const [ata] = await findAssociatedTokenPda({
        owner,
        mint: address(mint),
        tokenProgram: TOKEN_PROGRAM_ADDRESS,
      });
      const token = await rpc.getTokenAccountBalance(ata, { commitment: "confirmed" }).send();
      usdc = Number(token.value.uiAmountString ?? "0");
    } catch {
      usdc = 0;
    }
  }
  return { sol: Number(sol.value) / 1_000_000_000, usdc };
}

/** Faucet de Devnet: carga SOL + USDC de prueba en la burner de la sesión activa. */
export function FaucetButton() {
  const { role, session } = useRole();
  const wallet = session.wallet ?? getDemoWallet(role.id)?.publicKey ?? null;
  const balances = useApiQuery(
    `balances:${wallet ?? "none"}:${session.authVersion}`,
    () => (wallet ? readBalances(wallet) : Promise.reject(new Error("Sin wallet"))),
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sigs, setSigs] = useState<{ sol: string | null; usdc: string | null } | null>(null);

  const fund = async () => {
    setLoading(true);
    setError(null);
    setSigs(null);
    try {
      const res = await apiFetch("/api/devnet/faucet", FaucetResponse, {
        method: "POST",
        body: {},
      });
      setSigs({ sol: res.sol.signature, usdc: res.usdc.signature });
      if (res.sol.status === "error") setError(`SOL: ${res.sol.error ?? "falló el airdrop"}`);
      if (res.usdc.status === "error") setError(`USDC: ${res.usdc.error ?? "falló el mint"}`);
      if (res.usdc.status === "not_configured") setError("El faucet de USDC no está configurado");
      balances.refetch();
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const fmt = (n: number, max = 2) =>
    n.toLocaleString("es-AR", { maximumFractionDigits: max });

  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Fondos de prueba de Devnet"
        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground data-[popup-open]:bg-card data-[popup-open]:text-foreground"
      >
        <Droplets className="size-4" aria-hidden />
        <span className="hidden sm:inline">Fondos de prueba</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={8} collisionPadding={8}>
          <Popover.Popup className="glass w-72 rounded-xs p-4 outline-none">
            <div className="flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium">Faucet Devnet</h2>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  solo pruebas
                </span>
              </div>
              <p className="flex items-baseline justify-between text-xs text-muted-foreground">
                <span className="truncate">{role.label}</span>
                <span className="font-mono">{wallet ? shortHash(wallet) : "—"}</span>
              </p>
              <dl className="grid grid-cols-2 gap-3 rounded-lg bg-background/60 p-3">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">SOL</dt>
                  <dd className="tabular text-lg font-light">
                    {balances.loading ? "…" : fmt(balances.data?.sol ?? 0)}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">USDC prueba</dt>
                  <dd className="tabular text-lg font-light">
                    {balances.loading ? "…" : fmt(balances.data?.usdc ?? 0, 0)}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={fund}
                disabled={loading || session.status !== "ready"}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:opacity-50"
              >
                {loading ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden /> : <Droplets className="size-4" aria-hidden />}
                {loading ? "Cargando…" : "Cargar SOL + USDC"}
              </button>
              {error && <p role="alert" className="text-xs text-bad">{error}</p>}
              {sigs && (
                <p className="flex flex-col gap-1 text-xs text-ok motion-safe:animate-[fadein_250ms_ease-out]">
                  <span>Fondos enviados:</span>
                  {sigs.sol && <OnchainLink kind="tx" value={sigs.sol}>SOL en Solscan</OnchainLink>}
                  {sigs.usdc && <OnchainLink kind="tx" value={sigs.usdc}>USDC en Solscan</OnchainLink>}
                </p>
              )}
              {session.status !== "ready" && (
                <p className="text-[11px] text-muted-foreground">
                  {session.status === "signing-in" ? "Iniciando sesión con la burner…" : "Iniciá sesión para usar el faucet."}
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Devnet real — la request usa la wallet de la sesión (cookie SIWS).
              </p>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
