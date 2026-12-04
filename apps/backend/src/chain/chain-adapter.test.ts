import { afterEach, describe, expect, it, vi } from "vitest";

const KEYS = [
  "DATABASE_URL",
  "CHAIN_ADAPTER",
  "ATTESTER_SECRET_KEY",
  "SOLANA_PROGRAM_ID",
  "SOLANA_RPC_URL",
  "SOLANA_RPC_URL_FALLBACK",
] as const;

const saved = new Map<string, string | undefined>();

function setEnv(overrides: Record<string, string | undefined>): void {
  for (const key of KEYS) {
    if (!saved.has(key)) saved.set(key, process.env[key]);
    delete process.env[key];
  }
  Object.assign(process.env, {
    DATABASE_URL: "postgresql://u:p@localhost:5432/db",
    ...overrides,
  });
}

async function importContainer() {
  vi.resetModules();
  return import("../container");
}

afterEach(() => {
  for (const key of KEYS) {
    const value = saved.get(key);
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  vi.resetModules();
});

describe("selección de chain adapter", () => {
  it("mantiene FakeChain como default aunque no exista CHAIN_ADAPTER", async () => {
    setEnv({});
    const container = await importContainer();
    expect(container.getTxBuilder().constructor.name).toBe("FakeChain");
    expect(container.getChainVerifier().constructor.name).toBe("FakeChain");
    expect(container.getChainReader().constructor.name).toBe("FakeChain");
  });

  it("CHAIN_ADAPTER=solana falla ruidosamente sin ATTESTER_SECRET_KEY", async () => {
    setEnv({ CHAIN_ADAPTER: "solana" });
    const container = await importContainer();
    expect(() => container.getTxBuilder()).toThrow(/ATTESTER_SECRET_KEY/);
  });

  it("CHAIN_ADAPTER=solana construye los adaptadores reales sin tocar la red", async () => {
    setEnv({
      CHAIN_ADAPTER: "solana",
      ATTESTER_SECRET_KEY: "not-used-until-signing",
      SOLANA_RPC_URL: "https://api.devnet.solana.com",
    });
    const container = await importContainer();
    expect(container.getTxBuilder().constructor.name).toBe("SolanaTxBuilder");
    expect(container.getChainVerifier().constructor.name).toBe("SolanaChainVerifier");
    expect(container.getChainReader().constructor.name).toBe("SolanaChainReader");
    expect(container.getAttesterSigner().constructor.name).toBe("SolanaAttesterSigner");
  });
});
