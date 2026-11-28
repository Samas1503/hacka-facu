import "server-only";

import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@hacka/db/enums";
import { getServerEnv } from "@/server/env";

const SESSION_COOKIE = "session";
const SESSION_TTL_SECONDS = 12 * 60 * 60; // 12 h

export interface SessionPayload {
  userId: string;
  wallet: string;
  role: UserRole;
}

export interface SessionCookieOptions {
  name: string;
  httpOnly: boolean;
  secure: boolean;
  sameSite: "lax";
  path: string;
  maxAge: number;
}

// JWT HS256 (seguridad.md §2): { sub: userId, wallet, role, iat, exp: 12h }.
export class SessionManager {
  private key: Uint8Array | undefined;

  private secret(): Uint8Array {
    if (!this.key) {
      const secret = getServerEnv().SESSION_SECRET;
      if (!secret || secret.length < 32) {
        throw new Error("SESSION_SECRET no configurado (mínimo 32 bytes)");
      }
      this.key = new TextEncoder().encode(secret);
    }
    return this.key;
  }

  async sign({ userId, wallet, role }: SessionPayload): Promise<string> {
    return new SignJWT({ wallet, role })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(userId)
      .setIssuedAt()
      .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
      .sign(this.secret());
  }

  async verify(token: string): Promise<SessionPayload | null> {
    try {
      const { payload } = await jwtVerify(token, this.secret(), {
        algorithms: ["HS256"],
      });
      if (
        typeof payload.sub !== "string" ||
        typeof payload.wallet !== "string" ||
        typeof payload.role !== "string"
      ) {
        return null;
      }
      return {
        userId: payload.sub,
        wallet: payload.wallet,
        role: payload.role as UserRole,
      };
    } catch {
      return null;
    }
  }

  get cookieOptions(): SessionCookieOptions {
    return {
      name: SESSION_COOKIE,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    };
  }
}
