import "server-only";

import { AppError } from "@/server/errors";
import type { AuditLog } from "@/server/ports/audit";
import type { TokenFaucet } from "@/server/ports/token-faucet";
import type { FaucetResponse } from "@hacka/shared/api/devnet";

export const FAUCET_SOL_LAMPORTS = BigInt(1_000_000_000); // 1 SOL
export const FAUCET_USDC_AMOUNT = BigInt(100_000) * BigInt(1_000_000); // 100.000 USDC
/** 3 por wallet por día (clases.md §2). Lo aplica withApi en el endpoint. */
export const FAUCET_RATE_LIMIT = { key: "faucet", limit: 3, windowSec: 86_400 } as const;

export type SolanaCluster = "devnet" | "mainnet-beta" | "localnet";

export interface FaucetServiceDeps {
  faucet: TokenFaucet;
  cluster: () => SolanaCluster;
  audit: AuditLog;
}

function safeMessage(err: unknown): string {
  // Mensaje genérico: nunca devolver detalles que puedan incluir secretos.
  const msg = err instanceof Error ? err.message : "";
  return /airdrop|rate|limit|429/i.test(msg)
    ? "El RPC de Devnet rechazó el airdrop (límite). Probá en unos minutos."
    : "No se pudo completar la operación";
}

export class FaucetService {
  constructor(private readonly deps: FaucetServiceDeps) {}

  /** 1 SOL + 100.000 USDC de prueba. Solo Devnet. */
  async drip(wallet: string, actorUserId?: string): Promise<FaucetResponse> {
    if (this.deps.cluster() !== "devnet") {
      throw new AppError("FORBIDDEN", "El faucet solo está disponible en Devnet");
    }

    let sol: FaucetResponse["sol"];
    try {
      const signature = await this.deps.faucet.airdropSol(wallet, FAUCET_SOL_LAMPORTS);
      sol = { status: "ok", signature, amount: FAUCET_SOL_LAMPORTS.toString() };
    } catch (err) {
      sol = {
        status: "error",
        signature: null,
        amount: FAUCET_SOL_LAMPORTS.toString(),
        error: safeMessage(err),
      };
    }

    let usdc: FaucetResponse["usdc"];
    try {
      const r = await this.deps.faucet.mintUsdc(wallet, FAUCET_USDC_AMOUNT);
      usdc =
        r.status === "ok"
          ? { status: "ok", signature: r.signature, amount: FAUCET_USDC_AMOUNT.toString() }
          : { status: "not_configured", signature: null, amount: "0" };
    } catch (err) {
      usdc = {
        status: "error",
        signature: null,
        amount: FAUCET_USDC_AMOUNT.toString(),
        error: safeMessage(err),
      };
    }

    await this.deps.audit.log({
      action: "FAUCET_DRIP",
      actorId: actorUserId ?? null,
      actorWallet: wallet,
      entityType: "faucet",
      metadata: { sol: sol.status, usdc: usdc.status },
    });

    return { wallet, sol, usdc };
  }
}
