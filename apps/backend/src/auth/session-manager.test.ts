import { beforeEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";

import { SessionManager } from "./session-manager";

const SECRET = "test-secret-de-al-menos-32-bytes!!";

beforeEach(() => {
  process.env.DATABASE_URL = "postgresql://u:p@localhost:5432/db";
  process.env.SESSION_SECRET = SECRET;
});

describe("SessionManager", () => {
  it("sign/verify roundtrip", async () => {
    const sm = new SessionManager();
    const token = await sm.sign({
      userId: "user-1",
      wallet: "wallet-1",
      role: "user",
    });
    expect(await sm.verify(token)).toEqual({
      userId: "user-1",
      wallet: "wallet-1",
      role: "user",
    });
  });

  it("devuelve null para un token vencido", async () => {
    const key = new TextEncoder().encode(SECRET);
    const expired = await new SignJWT({ wallet: "w", role: "user" })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject("user-1")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 13 * 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(key);
    expect(await new SessionManager().verify(expired)).toBeNull();
  });

  it("devuelve null si la firma no coincide", async () => {
    const sm = new SessionManager();
    const token = await sm.sign({
      userId: "user-1",
      wallet: "w",
      role: "user",
    });
    const [header, payload] = token.split(".");
    const forged = `${header}.${payload}.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA`;
    expect(await sm.verify(forged)).toBeNull();
  });

  it("cookieOptions: httpOnly, lax, 12h, nombre session", () => {
    const opts = new SessionManager().cookieOptions;
    expect(opts.name).toBe("session");
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe("lax");
    expect(opts.path).toBe("/");
    expect(opts.maxAge).toBe(12 * 60 * 60);
    expect(opts.secure).toBe(process.env.NODE_ENV === "production");
  });

  it("falla sin SESSION_SECRET", async () => {
    delete process.env.SESSION_SECRET;
    vi.resetModules(); // getServerEnv cachea; reimport fresco sin el secreto
    const { SessionManager: FreshSM } = await import("./session-manager");
    const sm = new FreshSM();
    await expect(
      sm.sign({ userId: "u", wallet: "w", role: "user" }),
    ).rejects.toThrowError(/SESSION_SECRET/);
  });
});
