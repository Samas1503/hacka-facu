import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const ENV_KEYS = [
  "DATABASE_URL",
  "CRON_SECRET",
  "NEXT_PUBLIC_APP_URL",
] as const;

const saved: Record<string, string | undefined> = {};

function saveEnv() {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
  }
}

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

async function load() {
  vi.resetModules();
  const withApiMod = await import("./withApi");
  const sessionMod = await import("@hacka/backend/auth/session");
  const errorsMod = await import("@hacka/backend/errors");
  return { ...withApiMod, ...sessionMod, ...errorsMod };
}

beforeEach(() => {
  saveEnv();
  process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  process.env.CRON_SECRET = "test-cron-secret-value";
});

afterEach(() => {
  restoreEnv();
});

function req(
  url: string,
  init: RequestInit & { headers?: Record<string, string> } = {},
): Request {
  return new Request(url, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
    },
  });
}

describe("withApi", () => {
  it("devuelve 401 si auth=user sin sesión", async () => {
    const { withApi, setSessionForTests, resetSessionForTests } = await load();
    setSessionForTests(null);
    const handler = withApi({ auth: "user" }, async () => ({ ok: true }));
    const res = await handler(req("http://localhost:3000/api/me"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({
      error: { code: "UNAUTHORIZED", message: expect.any(String) },
    });
    expect(res.headers.get("x-request-id")).toBeTruthy();
    resetSessionForTests();
  });

  it("devuelve 403 si auth=attester con rol user", async () => {
    const { withApi, setSessionForTests, resetSessionForTests } = await load();
    setSessionForTests({
      userId: "11111111-1111-4111-a111-111111111111",
      wallet: "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH",
      role: "user",
    });
    const handler = withApi({ auth: "attester" }, async () => ({ ok: true }));
    const res = await handler(req("http://localhost:3000/api/attester/queue"));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
    resetSessionForTests();
  });

  it("devuelve 400 VALIDATION con issues en details", async () => {
    const { withApi } = await load();
    const Body = z.object({ wallet: z.string().min(32) });
    const handler = withApi({ auth: "public", body: Body }, async () => ({
      ok: true,
    }));
    const res = await handler(
      req("http://localhost:3000/api/auth/verify", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({ wallet: "corto" }),
      }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION");
    expect(body.error.details.issues).toEqual(expect.any(Array));
    expect(body.error.details.issues.length).toBeGreaterThan(0);
  });

  it("mapea AppError al httpStatus correspondiente", async () => {
    const { withApi, AppError } = await load();
    const handler = withApi({ auth: "public" }, async () => {
      throw new AppError("NOT_FOUND", "Empresa no encontrada");
    });
    const res = await handler(req("http://localhost:3000/api/companies/x"));
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.error).toEqual({
      code: "NOT_FOUND",
      message: "Empresa no encontrada",
    });
  });

  it("error desconocido → 500 sin detalles internos", async () => {
    const { withApi } = await load();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const handler = withApi({ auth: "public" }, async () => {
      throw new Error("secret stack trace DB password=hunter2");
    });
    const res = await handler(req("http://localhost:3000/api/boom"));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error.code).toBe("INTERNAL");
    expect(JSON.stringify(body)).not.toContain("hunter2");
    expect(JSON.stringify(body)).not.toContain("secret stack");
    spy.mockRestore();
  });

  it("Origin inválido en POST → 403", async () => {
    const { withApi } = await load();
    const handler = withApi({ auth: "public" }, async () => ({ ok: true }));
    const res = await handler(
      req("http://localhost:3000/api/companies", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example",
        },
        body: "{}",
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error.code).toBe("FORBIDDEN");
  });

  it("cron sin secreto → 401", async () => {
    const { withApi } = await load();
    const handler = withApi({ auth: "cron" }, async () => ({ ok: true }));
    const res = await handler(
      req("http://localhost:3000/api/cron/reconcile", {
        headers: { authorization: "Bearer wrong" },
      }),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("cron con secreto válido → 200", async () => {
    const { withApi } = await load();
    const handler = withApi({ auth: "cron" }, async () => ({ ok: true }));
    const res = await handler(
      req("http://localhost:3000/api/cron/reconcile", {
        headers: { authorization: "Bearer test-cron-secret-value" },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ data: { ok: true } });
  });

  it("reutiliza x-request-id entrante", async () => {
    const { withApi } = await load();
    const handler = withApi({ auth: "public" }, async () => ({ ok: true }));
    const res = await handler(
      req("http://localhost:3000/api/health", {
        headers: { "x-request-id": "req-fixed-id" },
      }),
    );
    expect(res.headers.get("x-request-id")).toBe("req-fixed-id");
  });

  describe("rateLimit: identificador", () => {
    const WALLET = "HN7cABqLq46Es1jh92dQQisAq662SmxELLLsHHe4YWrH";

    async function setup() {
      const mod = await load();
      const container = await import("@hacka/backend/container");
      const keys: string[] = [];
      container.overrideContainer({
        rateLimiter: {
          async hit(key: string) {
            keys.push(key);
            return { allowed: true, retryAfterSec: 0 };
          },
        },
      });
      return { ...mod, keys, container };
    }

    const withIp = (ip: string) => ({
      method: "GET",
      headers: { "x-forwarded-for": `${ip}, 10.0.0.1` },
    });

    it("faucet con sesión → por wallet (aunque cambie la IP)", async () => {
      const { withApi, setSessionForTests, resetSessionForTests, keys, container } =
        await setup();
      setSessionForTests({ userId: "11111111-1111-4111-a111-111111111111", wallet: WALLET, role: "user" });
      const handler = withApi(
        { auth: "user", rateLimit: { key: "faucet", limit: 3, windowSec: 60 } },
        async () => ({ ok: true }),
      );
      await handler(req("http://localhost:3000/api/devnet/faucet", withIp("1.1.1.1")));
      await handler(req("http://localhost:3000/api/devnet/faucet", withIp("2.2.2.2")));
      expect(keys).toEqual([`faucet:${WALLET}`, `faucet:${WALLET}`]);
      resetSessionForTests();
      container.resetContainer();
    });

    it("faucet sin sesión → por IP", async () => {
      const { withApi, setSessionForTests, resetSessionForTests, keys, container } =
        await setup();
      setSessionForTests(null);
      const handler = withApi(
        { auth: "public", rateLimit: { key: "faucet", limit: 3, windowSec: 60 } },
        async () => ({ ok: true }),
      );
      await handler(req("http://localhost:3000/api/devnet/faucet", withIp("1.1.1.1")));
      expect(keys).toEqual(["faucet:1.1.1.1"]);
      resetSessionForTests();
      container.resetContainer();
    });

    it("otros kinds siguen por IP aunque haya sesión", async () => {
      const { withApi, setSessionForTests, resetSessionForTests, keys, container } =
        await setup();
      setSessionForTests({ userId: "11111111-1111-4111-a111-111111111111", wallet: WALLET, role: "user" });
      const handler = withApi(
        { auth: "user", rateLimit: { key: "ai", limit: 3, windowSec: 60 } },
        async () => ({ ok: true }),
      );
      await handler(req("http://localhost:3000/api/ai", withIp("1.1.1.1")));
      await handler(req("http://localhost:3000/api/ai"));
      expect(keys).toEqual(["ai:1.1.1.1", `ai:${WALLET}`]);
      resetSessionForTests();
      container.resetContainer();
    });
  });
});
