import "server-only";
import { FakeChain } from "@/server/chain/fake";
import type {
  ChainReader,
  ChainVerifier,
  TxBuilder,
} from "@/server/chain/ports";
import { SessionManager } from "@/server/auth/session-manager";
import { getServerEnv } from "@/server/env";
import { getPublicEnv } from "@/shared/env.public";
import type { AuditLog } from "@/server/ports/audit";
import type { NoncesStore } from "@/server/ports/nonces";
import type { RateLimiter } from "@/server/ports/rate-limit";
import type { UsersStore } from "@/server/ports/users";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { MemoryNoncesStore } from "@/server/ports/memory/nonces";
import { MemoryRateLimiter } from "@/server/ports/memory/rate-limit";
import { MemoryUsersStore } from "@/server/ports/memory/users";
import { AuthService } from "@/server/services/auth.service";

/**
 * Registro lazy de dependencias (docs/specs/backend/arquitectura.md §1–§2).
 * Por ahora solo los puertos de cadena; los services se agregan en issues
 * posteriores.
 */
export type ContainerPorts = {
  txBuilder: TxBuilder;
  chainVerifier: ChainVerifier;
  chainReader: ChainReader;
  usersStore: UsersStore;
  noncesStore: NoncesStore;
  rateLimiter: RateLimiter;
  auditLog: AuditLog;
};

let overrides: Partial<ContainerPorts> = {};
let fakeSingleton: FakeChain | undefined;
let memoryStores:
  | {
      users: MemoryUsersStore;
      nonces: MemoryNoncesStore;
      rateLimiter: MemoryRateLimiter;
      audit: MemoryAuditLog;
    }
  | undefined;

function getFakeChain(): FakeChain {
  if (!fakeSingleton) {
    fakeSingleton = new FakeChain();
  }
  return fakeSingleton;
}

export function getTxBuilder(): TxBuilder {
  return overrides.txBuilder ?? getFakeChain();
}

export function getChainVerifier(): ChainVerifier {
  return overrides.chainVerifier ?? getFakeChain();
}

export function getChainReader(): ChainReader {
  return overrides.chainReader ?? getFakeChain();
}

// Stores: hoy adaptadores en memoria. TODO(#6): reemplazar por los repos de
// @hacka/db/repos (usersRepo, authNoncesRepo, rateLimitsRepo, auditRepo).
function getMemoryStores() {
  if (!memoryStores) {
    memoryStores = {
      users: new MemoryUsersStore(),
      nonces: new MemoryNoncesStore(),
      rateLimiter: new MemoryRateLimiter(),
      audit: new MemoryAuditLog(),
    };
  }
  return memoryStores;
}

export function getUsersStore(): UsersStore {
  return overrides.usersStore ?? getMemoryStores().users;
}

export function getNoncesStore(): NoncesStore {
  return overrides.noncesStore ?? getMemoryStores().nonces;
}

export function getRateLimiter(): RateLimiter {
  return overrides.rateLimiter ?? getMemoryStores().rateLimiter;
}

export function getAuditLog(): AuditLog {
  return overrides.auditLog ?? getMemoryStores().audit;
}

let authService: AuthService | undefined;

export function getAuthService(): AuthService {
  if (!authService) {
    const env = getServerEnv();
    authService = new AuthService({
      users: getUsersStore(),
      nonces: getNoncesStore(),
      sessions: new SessionManager(),
      audit: getAuditLog(),
      appUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
      attesterWallets: (env.ATTESTER_ADMIN_WALLETS ?? "")
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean),
    });
  }
  return authService;
}

/** Inyecta dependencias en tests (o FakeChain custom). */
export function overrideContainer(partial: Partial<ContainerPorts>): void {
  overrides = { ...overrides, ...partial };
  authService = undefined;
}

export function resetContainer(): void {
  overrides = {};
  fakeSingleton = undefined;
  memoryStores = undefined;
  authService = undefined;
}
