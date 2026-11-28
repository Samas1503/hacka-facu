import {
  address,
  createSolanaRpc,
  devnet,
  lamports,
  type Address,
  type Rpc,
  type Signature,
  type SolanaRpcApi,
} from "@solana/kit";

import {
  isRateLimitOrTransportError,
  jsonSafe,
  parseNumberEnv,
} from "./utils";

export type SolanaRpc = Rpc<SolanaRpcApi>;

export type CliOptions = {
  yes: boolean;
  dryRun: boolean;
  positional: string[];
};

export type RpcRuntime = {
  cluster: "devnet";
  rpcUrl: string;
  fallbackRpcUrl?: string;
  rpc: SolanaRpc;
  fallbackRpc?: SolanaRpc;
  yes: boolean;
  dryRun: boolean;
};

export const DEFAULT_DEVNET_RPC_URL = "https://api.devnet.solana.com";

function truthy(value: string | undefined): boolean {
  return value !== undefined && ["1", "true", "yes", "y", "on"].includes(value.toLowerCase());
}

export function parseCliOptions(argv = process.argv.slice(2)): CliOptions {
  const flags = new Set(argv.filter((arg) => arg.startsWith("--")));
  return {
    yes: flags.has("--yes") || truthy(process.env.YES),
    dryRun: truthy(process.env.DRY_RUN) || flags.has("--dry-run"),
    positional: argv.filter((arg) => !arg.startsWith("--")),
  };
}

function validateRpcUrl(raw: string, label: string): string {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("bad protocol");
    return url.toString();
  } catch {
    throw new Error(`${label} debe ser una URL HTTP(S) válida`);
  }
}

function createDevnetRpc(url: string): SolanaRpc {
  return createSolanaRpc(devnet(url)) as SolanaRpc;
}

export function createRpcRuntime(cli: CliOptions = parseCliOptions()): RpcRuntime {
  const cluster = process.env.SOLANA_CLUSTER ?? "devnet";
  if (cluster !== "devnet") {
    throw new Error(
      `Estos scripts son solo para Devnet. SOLANA_CLUSTER=${cluster}; no se continúa para evitar tocar otra red.`,
    );
  }

  const rpcUrl = validateRpcUrl(
    process.env.SOLANA_RPC_URL ?? process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? DEFAULT_DEVNET_RPC_URL,
    "SOLANA_RPC_URL",
  );
  if (/mainnet/i.test(rpcUrl)) {
    throw new Error("SOLANA_RPC_URL apunta a mainnet; estos scripts están limitados a Devnet.");
  }
  const fallbackRaw = process.env.SOLANA_RPC_URL_FALLBACK;
  const fallbackRpcUrl = fallbackRaw ? validateRpcUrl(fallbackRaw, "SOLANA_RPC_URL_FALLBACK") : undefined;
  if (fallbackRpcUrl && /mainnet/i.test(fallbackRpcUrl)) {
    throw new Error("SOLANA_RPC_URL_FALLBACK apunta a mainnet; estos scripts están limitados a Devnet.");
  }

  return {
    cluster: "devnet",
    rpcUrl,
    fallbackRpcUrl,
    rpc: createDevnetRpc(rpcUrl),
    fallbackRpc: fallbackRpcUrl ? createDevnetRpc(fallbackRpcUrl) : undefined,
    yes: cli.yes,
    dryRun: cli.dryRun,
  };
}

/** Ejecuta una llamada RPC y, solo ante errores de transporte/rate-limit, reintenta en el fallback configurado. */
export async function rpcCall<T>(
  runtime: Pick<RpcRuntime, "rpc" | "fallbackRpc">,
  label: string,
  operation: (rpc: SolanaRpc) => Promise<T>,
): Promise<T> {
  try {
    return await operation(runtime.rpc);
  } catch (primaryError) {
    if (!runtime.fallbackRpc || !isRateLimitOrTransportError(primaryError)) {
      throw primaryError;
    }
    console.warn(`[rpc] ${label}: falló el RPC primario; reintentando con SOLANA_RPC_URL_FALLBACK…`);
    try {
      return await operation(runtime.fallbackRpc);
    } catch (fallbackError) {
      throw fallbackError;
    }
  }
}

function commitmentReached(status: string | null | undefined): boolean {
  return status === "confirmed" || status === "finalized";
}

export async function confirmSignature(
  runtime: RpcRuntime,
  signature: Signature,
  label = "transacción",
): Promise<void> {
  const timeoutMs = parseNumberEnv("TX_CONFIRMATION_TIMEOUT_MS", 90_000);
  const started = Date.now();
  let lastError: unknown;
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await rpcCall(runtime, `confirmar ${label}`, (rpc) =>
        rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send(),
      );
      const status = response.value[0];
      if (status?.err) {
        throw new Error(`${label} falló on-chain: ${JSON.stringify(jsonSafe(status.err))}`);
      }
      if (status && (commitmentReached(status.confirmationStatus) || status.confirmations === null)) {
        return;
      }
    } catch (error) {
      lastError = error;
      if (!isRateLimitOrTransportError(error)) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }
  if (lastError) throw lastError;
  throw new Error(`Timeout esperando confirmación de ${label} (${signature})`);
}

/** Pide un airdrop en Devnet y espera confirmación. El caller decide antes si realmente debe ejecutarse. */
export async function requestAirdropAndConfirm(
  runtime: RpcRuntime,
  destination: Address | string,
  amountLamports: bigint,
): Promise<Signature> {
  const retries = Math.max(1, Math.floor(parseNumberEnv("AIRDROP_RETRIES", 3)));
  const delayMs = Math.max(0, parseNumberEnv("AIRDROP_RETRY_DELAY_MS", 5_000));
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const signature = await rpcCall(runtime, "requestAirdrop", (rpc) =>
        rpc.requestAirdrop(address(destination), lamports(amountLamports), { commitment: "confirmed" }).send(),
      );
      await confirmSignature(runtime, signature, "airdrop de SOL");
      return signature;
    } catch (error) {
      lastError = error;
      if (!isRateLimitOrTransportError(error) || attempt === retries) break;
      console.warn(
        `[rpc] airdrop intento ${attempt}/${retries} falló por red/rate-limit; reintentando en ${Math.round(delayMs / 1000)} s…`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}
