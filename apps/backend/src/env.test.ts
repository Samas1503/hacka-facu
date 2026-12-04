import { afterEach, describe, expect, it, vi } from "vitest";

const ENV_KEYS = [
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "SOLANA_CLUSTER",
  "SOLANA_RPC_URL",
  "SOLANA_RPC_URL_FALLBACK",
  "SIMULATED_APY_BPS",
  "NEXT_PUBLIC_DEMO_WALLETS",
] as const;

const saved: Record<string, string | undefined> = {};

function cleanEnv(overrides: Record<string, string | undefined>) {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  Object.assign(process.env, overrides);
}

async function importFresh() {
  vi.resetModules();
  return import("./env");
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
});

describe("getServerEnv", () => {
  it("falla si falta DATABASE_URL", async () => {
    cleanEnv({});
    const { getServerEnv } = await importFresh();
    expect(() => getServerEnv()).toThrowError();
  });

  it("falla si hay DEMO_WALLETS fuera de devnet", async () => {
    cleanEnv({
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      SOLANA_CLUSTER: "mainnet-beta",
      NEXT_PUBLIC_DEMO_WALLETS: "[]",
    });
    const { getServerEnv } = await importFresh();
    expect(() => getServerEnv()).toThrowError(/devnet/);
  });

  it("aplica defaults con solo DATABASE_URL", async () => {
    cleanEnv({ DATABASE_URL: "postgresql://u:p@localhost:5432/db" });
    const { getServerEnv } = await importFresh();
    const env = getServerEnv();
    expect(env.SOLANA_CLUSTER).toBe("devnet");
    expect(env.SIMULATED_APY_BPS).toBe(500);
    expect(env.SOLANA_RPC_URL).toBe("https://api.devnet.solana.com");
    expect(getServerEnv()).toBe(env); // cachea el resultado
  });
});
