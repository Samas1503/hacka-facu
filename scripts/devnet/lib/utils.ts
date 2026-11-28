import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, renameSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const LIB_DIR = dirname(fileURLToPath(import.meta.url));

/** scripts/devnet */
export const SCRIPT_DIR = resolve(LIB_DIR, "..");
/** Raíz del monorepo. */
export const REPO_ROOT = resolve(SCRIPT_DIR, "../..");
/** Artefactos locales y secretos de Devnet. Todo este directorio está gitignored. */
export const OUT_DIR = resolve(SCRIPT_DIR, "out");

export const USDC_DECIMALS = 6;
export const USDC_SCALE = 1_000_000n;
export const LAMPORTS_PER_SOL = 1_000_000_000n;

export function ensureOutDir(): void {
  mkdirSync(OUT_DIR, { recursive: true });
}

export function outFile(name: string): string {
  return resolve(OUT_DIR, name);
}

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export function bytesToHex(bytes: Uint8Array): string {
  return `0x${Buffer.from(bytes).toString("hex")}`;
}

/** Convierte valores con bigint / Uint8Array a algo serializable por JSON. */
export function jsonSafe(value: unknown): JsonValue {
  if (value === null || value === undefined) return null;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return bytesToHex(value);
  if (Array.isArray(value)) return value.map((item) => jsonSafe(item));
  if (typeof value === "object") {
    const out: Record<string, JsonValue> = {};
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === "function" || typeof item === "symbol") continue;
      out[key] = jsonSafe(item);
    }
    return out;
  }
  return String(value);
}

export function writeJsonAtomic(path: string, value: unknown, mode?: number): void {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(jsonSafe(value), null, 2)}\n`, {
    encoding: "utf8",
    mode,
  });
  renameSync(tmp, path);
}

export function sha256Bytes(text: string): Uint8Array {
  return new Uint8Array(createHash("sha256").update(text, "utf8").digest());
}

export function formatUsdc(amount: bigint | number): string {
  const value = BigInt(amount);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  const whole = abs / USDC_SCALE;
  const fraction = (abs % USDC_SCALE).toString().padStart(USDC_DECIMALS, "0");
  return `${sign}${whole}.${fraction} USDC-test`;
}

export function formatSol(lamports: bigint | number): string {
  const value = BigInt(lamports);
  const sign = value < 0n ? "-" : "";
  const abs = value < 0n ? -value : value;
  const whole = abs / LAMPORTS_PER_SOL;
  const fraction = (abs % LAMPORTS_PER_SOL).toString().padStart(9, "0").replace(/0+$/, "");
  return `${sign}${whole}${fraction ? `.${fraction}` : ""} SOL`;
}

export function parseBigIntEnv(name: string, defaultValue: bigint): bigint {
  const raw = process.env[name];
  if (!raw || raw.trim() === "") return defaultValue;
  try {
    const value = BigInt(raw.trim());
    if (value < 0n) throw new Error("negative");
    return value;
  } catch {
    throw new Error(`${name} debe ser un entero positivo en unidades base (recibido: un valor inválido)`);
  }
}

export function parseNumberEnv(name: string, defaultValue: number): number {
  const raw = process.env[name];
  if (!raw || raw.trim() === "") return defaultValue;
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${name} debe ser numérico`);
  }
  return value;
}

export function parseCsvBigIntsEnv(name: string, defaultValue: bigint[]): bigint[] {
  const raw = process.env[name];
  if (!raw || raw.trim() === "") return defaultValue;
  const values = raw.split(",").map((part) => {
    try {
      const value = BigInt(part.trim());
      if (value <= 0n) throw new Error("non-positive");
      return value;
    } catch {
      throw new Error(`${name} debe ser una CSV de enteros positivos en unidades base`);
    }
  });
  if (values.length === 0) throw new Error(`${name} no puede estar vacía`);
  return values;
}

export function solscanTxUrl(signature: string): string {
  return `https://solscan.io/tx/${signature}?cluster=devnet`;
}

export function solscanAccountUrl(address: string): string {
  return `https://solscan.io/account/${address}?cluster=devnet`;
}

export function isRateLimitOrTransportError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /429|rate.?limit|too many requests|403|5\d\d|fetch failed|failed to fetch|timeout|timed out|ECONN|ENOTFOUND|EAI_AGAIN|network|socket|unavailable/i.test(text);
}

export function rpcHint(error: unknown): string {
  if (!isRateLimitOrTransportError(error)) return "";
  return [
    "",
    "Parece un problema de red/rate-limit del RPC.",
    "Probá con un RPC dedicado en SOLANA_RPC_URL y/o configurá SOLANA_RPC_URL_FALLBACK (Helius, Triton, QuickNode, etc.).",
  ].join("\n");
}

export function formatUnknownError(error: unknown): string {
  const base = error instanceof Error ? error.stack ?? error.message : String(error);
  return `${base}${rpcHint(error)}`;
}

export function runMain(scriptName: string, main: () => Promise<void>): void {
  main().catch((error: unknown) => {
    console.error(`\n[${scriptName}] ERROR: ${formatUnknownError(error)}`);
    process.exitCode = 1;
  });
}
