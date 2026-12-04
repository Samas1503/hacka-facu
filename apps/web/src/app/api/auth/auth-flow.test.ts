import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateKeyPairSigner,
  getBase58Decoder,
  getUtf8Encoder,
  signBytes,
} from "@solana/kit";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const ENV_KEYS = [
  "DATABASE_URL",
  "SESSION_SECRET",
  "NEXT_PUBLIC_APP_URL",
  "ATTESTER_ADMIN_WALLETS",
] as const;

const SECRET = "test-secret-de-al-menos-32-bytes!!";
const saved: Record<string, string | undefined> = {};

const APP_URL = "http://localhost:3000";

async function loadModules() {
  vi.resetModules();
  const nonceRoute = await import("./nonce/route");
  const verifyRoute = await import("./verify/route");
  const logoutRoute = await import("./logout/route");
  const meRoute = await import("../me/route");
  const container = await import("@hacka/backend/container");
  const session = await import("@hacka/backend/auth/session");
  return { nonceRoute, verifyRoute, logoutRoute, meRoute, container, session };
}

beforeEach(() => {
  for (const key of ENV_KEYS) saved[key] = process.env[key];
  process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
  process.env.SESSION_SECRET = SECRET;
  process.env.NEXT_PUBLIC_APP_URL = APP_URL;
  delete process.env.ATTESTER_ADMIN_WALLETS;
});

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

afterEach(() => {
  restoreEnv();
});

async function newWallet() {
  const signer = await generateKeyPairSigner();
  return {
    address: signer.address as string,
    sign: async (message: string) =>
      getBase58Decoder().decode(
        await signBytes(
          signer.keyPair.privateKey,
          getUtf8Encoder().encode(message),
        ),
      ),
  };
}

function parseIssuedAt(message: string): string {
  const match = message.match(/^Issued At: (.+)$/m);
  if (!match) throw new Error("Issued At no encontrado en el mensaje");
  return match[1];
}

async function requestNonce(mods: Awaited<ReturnType<typeof loadModules>>, wallet: string) {
  const res = await mods.nonceRoute.GET(
    new Request(`${APP_URL}/api/auth/nonce?wallet=${wallet}`),
  );
  const json = (await res.json()) as {
    data?: { nonce: string; message: string; expiresAt: string };
    error?: { code: string };
  };
  return { res, data: json.data };
}

async function verifyWith(
  mods: Awaited<ReturnType<typeof loadModules>>,
  wallet: string,
  message: string,
  signature: string,
  nonce: string,
) {
  return mods.verifyRoute.POST(
    new Request(`${APP_URL}/api/auth/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        wallet,
        signature,
        nonce,
        issuedAt: parseIssuedAt(message),
      }),
    }),
  );
}

async function login(mods: Awaited<ReturnType<typeof loadModules>>) {
  const wallet = await newWallet();
  const { data } = await requestNonce(mods, wallet.address);
  expect(data).toBeDefined();
  const signature = await wallet.sign(data!.message);
  const res = await verifyWith(
    mods,
    wallet.address,
    data!.message,
    signature,
    data!.nonce,
  );
  return { wallet, res, nonceData: data! };
}

describe("flujo SIWS", () => {
  it("login completo: nonce → firma → verify → cookie → /me", async () => {
    const mods = await loadModules();
    const { wallet, res, nonceData } = await login(mods);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.wallet).toBe(wallet.address);
    expect(body.data.role).toBe("user");
    expect(nonceData.message).toContain("hacka-facu");
    expect(nonceData.message).toContain(`URI: ${APP_URL}`);

    const setCookie = res.headers.get("set-cookie");
    expect(setCookie).toMatch(/^session=/);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=lax");

    const cookie = setCookie!.split(";")[0];
    const meRes = await mods.meRoute.GET(
      new Request(`${APP_URL}/api/me`, {
        headers: { cookie },
      }),
    );
    expect(meRes.status).toBe(200);
    const me = await meRes.json();
    expect(me.data.wallet).toBe(wallet.address);
    expect(me.data.companies).toEqual([]);
    restoreEnv();
  });

  it("getSession lee la cookie del request", async () => {
    const mods = await loadModules();
    const { res } = await login(mods);
    const cookie = res.headers.get("set-cookie")!.split(";")[0];
    const session = await mods.session.getSession(
      new Request(`${APP_URL}/api/me`, { headers: { cookie } }),
    );
    expect(session).not.toBeNull();
    expect(session!.role).toBe("user");
    restoreEnv();
  });

  it("rechaza una firma inválida", async () => {
    const mods = await loadModules();
    const wallet = await newWallet();
    const other = await newWallet();
    const { data } = await requestNonce(mods, wallet.address);
    const badSig = await other.sign(data!.message); // firma de otra clave
    const res = await verifyWith(
      mods,
      wallet.address,
      data!.message,
      badSig,
      data!.nonce,
    );
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe("UNAUTHORIZED");
    restoreEnv();
  });

  it("rechaza un nonce reusado", async () => {
    const mods = await loadModules();
    const { wallet, res, nonceData } = await login(mods);
    expect(res.status).toBe(200);
    // Segundo intento con el mismo nonce y una firma válida.
    const sig2 = await wallet.sign(nonceData.message);
    const res2 = await verifyWith(
      mods,
      wallet.address,
      nonceData.message,
      sig2,
      nonceData.nonce,
    );
    expect(res2.status).toBe(401);
    restoreEnv();
  });

  it("rechaza un nonce de otra wallet", async () => {
    const mods = await loadModules();
    const alice = await newWallet();
    const bob = await newWallet();
    // Alice pide el nonce pero Bob intenta usarlo.
    const { data } = await requestNonce(mods, alice.address);
    const bobMessage = data!.message.replaceAll(alice.address, bob.address);
    const bobSig = await bob.sign(bobMessage);
    const res = await verifyWith(
      mods,
      bob.address,
      bobMessage,
      bobSig,
      data!.nonce,
    );
    expect(res.status).toBe(401);
    restoreEnv();
  });

  it("asigna rol attester si la wallet está en ATTESTER_ADMIN_WALLETS", async () => {
    const wallet = await newWallet();
    process.env.ATTESTER_ADMIN_WALLETS = wallet.address;
    const mods = await loadModules();
    const { data } = await requestNonce(mods, wallet.address);
    const sig = await wallet.sign(data!.message);
    const res = await verifyWith(
      mods,
      wallet.address,
      data!.message,
      sig,
      data!.nonce,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.role).toBe("attester");
    restoreEnv();
  });

  it("rate limit: 429 con retry-after después de 10/min", async () => {
    const mods = await loadModules();
    const wallet = await newWallet();
    const headers = { "x-forwarded-for": "1.2.3.4" };
    let last: Response | undefined;
    for (let i = 0; i < 11; i++) {
      last = await mods.nonceRoute.GET(
        new Request(
          `${APP_URL}/api/auth/nonce?wallet=${wallet.address}`,
          { headers },
        ),
      );
    }
    expect(last!.status).toBe(429);
    expect((await last!.json()).error.code).toBe("RATE_LIMITED");
    expect(last!.headers.get("retry-after")).not.toBeNull();
    restoreEnv();
  });

  it("logout borra la cookie", async () => {
    const mods = await loadModules();
    const res = await mods.logoutRoute.POST(
      new Request(`${APP_URL}/api/auth/logout`, { method: "POST" }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
    restoreEnv();
  });

  it("/me sin sesión devuelve 401", async () => {
    const mods = await loadModules();
    const res = await mods.meRoute.GET(new Request(`${APP_URL}/api/me`));
    expect(res.status).toBe(401);
    restoreEnv();
  });
});
