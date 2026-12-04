import "server-only";

import { randomBytes } from "node:crypto";
import type { UserRole } from "@hacka/shared/domain";
import { buildSiwsMessage } from "@hacka/shared/siws";
import { verifySiwsSignature } from "@/server/auth/siws-verify";
import {
  SessionManager,
  type SessionCookieOptions,
} from "@/server/auth/session-manager";
import { AppError } from "@/server/errors";
import type { AuditLog } from "@/server/ports/audit";
import type { NoncesStore } from "@/server/ports/nonces";
import type { UsersStore } from "@/server/ports/users";

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 min (seguridad.md §2)

export interface IssuedNonce {
  nonce: string;
  message: string;
  expiresAt: string; // ISO
}

export interface AuthVerifyInput {
  wallet: string;
  signature: string; // base58
  nonce: string;
  issuedAt: string; // ISO; va dentro del mensaje firmado
}

export interface AuthSession {
  userId: string;
  wallet: string;
  role: UserRole;
  token: string;
  cookie: SessionCookieOptions;
}

export interface AuthServiceDeps {
  users: UsersStore;
  nonces: NoncesStore;
  sessions: SessionManager;
  audit: AuditLog;
  appUrl: string; // NEXT_PUBLIC_APP_URL
  attesterWallets: string[]; // ATTESTER_ADMIN_WALLETS (CSV)
}

// docs/specs/backend/clases.md §2 AuthService · seguridad.md §2 (SIWS).
export class AuthService {
  constructor(private readonly deps: AuthServiceDeps) {}

  async issueNonce(wallet: string): Promise<IssuedNonce> {
    const nonce = randomBytes(32).toString("hex");
    const issuedAt = new Date();
    const expiresAt = new Date(issuedAt.getTime() + NONCE_TTL_MS);
    const message = buildSiwsMessage({
      wallet,
      appUrl: this.deps.appUrl,
      nonce,
      issuedAt: issuedAt.toISOString(),
    });
    await this.deps.nonces.create({ nonce, wallet, expiresAt });
    return { nonce, message, expiresAt: expiresAt.toISOString() };
  }

  async verify(input: AuthVerifyInput): Promise<AuthSession> {
    const { wallet, signature, nonce, issuedAt } = input;
    const invalid = () =>
      new AppError("UNAUTHORIZED", "Credenciales inválidas");

    const message = buildSiwsMessage({
      wallet,
      appUrl: this.deps.appUrl,
      nonce,
      issuedAt,
    });
    const signatureOk = await verifySiwsSignature({
      wallet,
      message,
      signatureBase58: signature,
    });
    if (!signatureOk) throw invalid();

    // consume es atómico: rechaza vencido, usado o de otra wallet.
    const consumed = await this.deps.nonces.consume(
      nonce,
      wallet,
      new Date(),
    );
    if (!consumed) throw invalid();

    const role: UserRole = this.deps.attesterWallets.includes(wallet)
      ? "attester"
      : "user";
    const user = await this.deps.users.upsertByWallet({ wallet, role });

    const sessions = this.deps.sessions;
    const token = await sessions.sign({
      userId: user.id,
      wallet: user.wallet,
      role: user.role,
    });
    await this.deps.audit.log({
      action: "LOGIN",
      actorId: user.id,
      actorWallet: user.wallet,
    });
    return {
      userId: user.id,
      wallet: user.wallet,
      role: user.role,
      token,
      cookie: sessions.cookieOptions,
    };
  }
}
