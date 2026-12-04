import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { MemoryAuditLog } from "@hacka/backend/ports/memory/audit";
import { MemoryRateLimiter } from "@hacka/backend/ports/memory/rate-limit";
import { FakeTokenFaucet } from "@hacka/backend/ports/memory/token-faucet";
import { FaucetResponse } from "@hacka/shared/api/devnet";

import { POST } from "./route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const WALLET = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
const session: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: WALLET,
  role: "user",
};

const call = () =>
  POST(new Request("http://localhost:3000/api/devnet/faucet", { method: "POST" }));

let faucet: FakeTokenFaucet;

beforeEach(() => {
  faucet = new FakeTokenFaucet();
  overrideContainer({
    tokenFaucet: faucet,
    solanaCluster: "devnet",
    rateLimiter: new MemoryRateLimiter(),
    auditLog: new MemoryAuditLog(),
  });
  setSessionForTests(session);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("POST /api/devnet/faucet", () => {
  it("sin sesión → 401", async () => {
    setSessionForTests(null);
    expect((await call()).status).toBe(401);
  });

  it("devnet: 1 SOL + 100.000 USDC a la wallet de la sesión", async () => {
    const res = await call();
    expect(res.status).toBe(200);
    const data = FaucetResponse.parse((await res.json()).data);
    expect(data.wallet).toBe(WALLET);
    expect(data.sol).toMatchObject({ status: "ok", amount: "1000000000" });
    expect(data.usdc).toMatchObject({ status: "ok", amount: "100000000000" });
    expect(faucet.calls).toEqual([
      { kind: "sol", wallet: WALLET, amount: BigInt(1_000_000_000) },
      { kind: "usdc", wallet: WALLET, amount: BigInt(100_000_000_000) },
    ]);
  });

  it("fuera de devnet → 403 y no llama al faucet", async () => {
    overrideContainer({ solanaCluster: "mainnet-beta" });
    const res = await call();
    expect(res.status).toBe(403);
    expect(faucet.calls).toHaveLength(0);
  });

  it("sin mint configurado → SOL ok + USDC not_configured", async () => {
    overrideContainer({ tokenFaucet: new FakeTokenFaucet({ usdcConfigured: false }) });
    const res = await call();
    expect(res.status).toBe(200);
    const data = FaucetResponse.parse((await res.json()).data);
    expect(data.sol.status).toBe("ok");
    expect(data.usdc).toMatchObject({ status: "not_configured", signature: null });
  });

  it("airdrop SOL falla → status error sin romper el USDC", async () => {
    overrideContainer({ tokenFaucet: new FakeTokenFaucet({ failSol: true }) });
    const data = FaucetResponse.parse((await (await call()).json()).data);
    expect(data.sol.status).toBe("error");
    expect(data.usdc.status).toBe("ok");
  });

  it("4ª solicitud del día → 429 con retry-after", async () => {
    for (let i = 0; i < 3; i++) expect((await call()).status).toBe(200);
    const res = await call();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).not.toBeNull();
  });
});
