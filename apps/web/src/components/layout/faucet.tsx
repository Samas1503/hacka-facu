"use client";

import { Popover } from "@base-ui/react/popover";
import { Droplets, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { shortHash } from "@/lib/format";
import { useRole } from "./role-context";

const WALLETS: Record<string, string> = {
  pyme1: "Via1AndinaSRL1111111111111111111111111111",
  pyme2: "LogPunaSA111111111111111111111111111111111",
  pyme3: "SegurNOA1111111111111111111111111111111111",
  minera: "MineraDemo1111111111111111111111111111111",
  attester: "Attestro1111111111111111111111111111111111",
};

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Faucet de Devnet: carga SOL + USDC de prueba en la wallet del rol activo. */
export function FaucetButton() {
  const { role } = useRole();
  const [sol, setSol] = useState(1.84);
  const [usdc, setUsdc] = useState(38_500);
  const [loading, setLoading] = useState(false);
  const [sigs, setSigs] = useState<{ sol: string; usdc: string } | null>(null);
  const wallet = WALLETS[role.id] ?? WALLETS.pyme1;

  const fund = async () => {
    setLoading(true);
    setSigs(null);
    // TODO(api): POST /api/devnet/faucet { wallet } → { solSignature, usdcSignature }
    // y leer los saldos reales del RPC en vez de sumarlos acá.
    await delay(1400);
    setSol((s) => s + 1);
    setUsdc((u) => u + 1_000);
    setSigs({
      sol: "FaucetSo1Demo" + wallet.slice(0, 20),
      usdc: "FaucetUsdcDemo" + wallet.slice(0, 20),
    });
    setLoading(false);
  };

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
        <Popover.Positioner
          side="bottom"
          align="end"
          sideOffset={8}
          collisionPadding={8}
        >
          <Popover.Popup className="glass w-72 rounded-xl p-4 outline-none">
            <div className="flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-medium">Faucet Devnet</h2>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                  solo pruebas
                </span>
              </div>
              <p className="flex items-baseline justify-between text-xs text-muted-foreground">
                <span className="truncate">{role.label}</span>
                <span className="font-mono">{shortHash(wallet)}</span>
              </p>
              <dl className="grid grid-cols-2 gap-3 rounded-lg bg-background/60 p-3">
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    SOL
                  </dt>
                  <dd className="tabular text-lg font-light">
                    {sol.toLocaleString("es-AR", {
                      maximumFractionDigits: 2,
                    })}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5">
                  <dt className="text-[10px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
                    USDC prueba
                  </dt>
                  <dd className="tabular text-lg font-light">
                    {usdc.toLocaleString("es-AR")}
                  </dd>
                </div>
              </dl>
              <button
                type="button"
                onClick={fund}
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:opacity-50"
              >
                {loading ? (
                  <LoaderCircle
                    className="size-4 motion-safe:animate-spin"
                    aria-hidden
                  />
                ) : (
                  <Droplets className="size-4" aria-hidden />
                )}
                {loading ? "Cargando…" : "Cargar 1 SOL + 1.000 USDC"}
              </button>
              {sigs && (
                <p className="flex flex-col gap-1 text-xs text-ok motion-safe:animate-[fadein_250ms_ease-out]">
                  <span>Fondos cargados:</span>
                  <OnchainLink kind="tx" value={sigs.sol}>
                    SOL en Solscan
                  </OnchainLink>
                  <OnchainLink kind="tx" value={sigs.usdc}>
                    USDC en Solscan
                  </OnchainLink>
                </p>
              )}
              <p className="text-[11px] text-muted-foreground">
                Simulado — en la demo firma la burner del rol activo.
              </p>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
