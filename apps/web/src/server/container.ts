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
import { StorageService } from "@/server/integrations/storage";
import type { AuditLog } from "@/server/ports/audit";
import type { CompaniesStore } from "@/server/ports/companies";
import type { DocumentsStore } from "@/server/ports/documents";
import type { NoncesStore } from "@/server/ports/nonces";
import type { RateLimiter } from "@/server/ports/rate-limit";
import type { UsersStore } from "@/server/ports/users";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryDocumentsStore } from "@/server/ports/memory/documents";
import { MemoryNoncesStore } from "@/server/ports/memory/nonces";
import { MemoryRateLimiter } from "@/server/ports/memory/rate-limit";
import { MemoryUsersStore } from "@/server/ports/memory/users";
import { AuthService } from "@/server/services/auth.service";
import { CompanyService } from "@/server/services/company.service";
import { CryptoService } from "@/server/services/crypto.service";
import {
  DocumentService,
  type DocumentCrypto,
  type DocumentStorage,
} from "@/server/services/document.service";

/**
 * Registro lazy de dependencias (docs/specs/backend/arquitectura.md §1–§2).
 * Stores: hoy adaptadores en memoria. TODO(#6): reemplazar por los repos de
 * @hacka/db/repos (usersRepo, authNoncesRepo, rateLimitsRepo, auditRepo, etc.).
 */
export type ContainerPorts = {
  txBuilder: TxBuilder;
  chainVerifier: ChainVerifier;
  chainReader: ChainReader;
  usersStore: UsersStore;
  noncesStore: NoncesStore;
  rateLimiter: RateLimiter;
  auditLog: AuditLog;
  companiesStore: CompaniesStore;
  documentsStore: DocumentsStore;
  cryptoService: DocumentCrypto;
  storageService: DocumentStorage;
  cuitPepper: string;
};

let overrides: Partial<ContainerPorts> = {};
let fakeSingleton: FakeChain | undefined;
let memoryStores:
  | {
      users: MemoryUsersStore;
      nonces: MemoryNoncesStore;
      rateLimiter: MemoryRateLimiter;
      audit: MemoryAuditLog;
      companies: InMemoryCompaniesStore;
      documents: InMemoryDocumentsStore;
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

function getMemoryStores() {
  if (!memoryStores) {
    memoryStores = {
      users: new MemoryUsersStore(),
      nonces: new MemoryNoncesStore(),
      rateLimiter: new MemoryRateLimiter(),
      audit: new MemoryAuditLog(),
      companies: new InMemoryCompaniesStore(),
      documents: new InMemoryDocumentsStore(),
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

export function getCompaniesStore(): CompaniesStore {
  return overrides.companiesStore ?? getMemoryStores().companies;
}

export function getDocumentsStore(): DocumentsStore {
  return overrides.documentsStore ?? getMemoryStores().documents;
}

export function getCryptoService(): DocumentCrypto {
  return overrides.cryptoService ?? new CryptoService();
}

export function getStorageService(): DocumentStorage {
  return overrides.storageService ?? new StorageService();
}

export function getCuitPepper(): string | undefined {
  return overrides.cuitPepper ?? getServerEnv().CUIT_PEPPER;
}

let authService: AuthService | undefined;
let companyService: CompanyService | undefined;
let documentService: DocumentService | undefined;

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

export function getCompanyService(): CompanyService {
  if (!companyService) {
    companyService = new CompanyService(
      getCompaniesStore(),
      () => getCuitPepper(),
    );
  }
  return companyService;
}

export function getDocumentService(): DocumentService {
  if (!documentService) {
    documentService = new DocumentService(
      getDocumentsStore(),
      getCompaniesStore(),
      // Lazy: DOC_ENCRYPTION_KEY solo se exige al cifrar/descifrar.
      {
        encrypt: (buf) => getCryptoService().encrypt(buf),
        decrypt: (enc) => getCryptoService().decrypt(enc),
      },
      getStorageService(),
    );
  }
  return documentService;
}

/** Inyecta dependencias en tests (o FakeChain custom). */
export function overrideContainer(partial: Partial<ContainerPorts>): void {
  overrides = { ...overrides, ...partial };
  authService = undefined;
  companyService = undefined;
  documentService = undefined;
}

export function resetContainer(): void {
  overrides = {};
  fakeSingleton = undefined;
  memoryStores = undefined;
  authService = undefined;
  companyService = undefined;
  documentService = undefined;
}
