import "server-only";
import { address, getBase58Decoder } from "@solana/kit";
import { reconciliationRepo } from "@hacka/db/repos";

import { FakeChain } from "@/server/chain/fake";
import { SolanaChainReader } from "@/server/chain/chain-reader";
import { SolanaChainVerifier } from "@/server/chain/chain-verifier";
import { SolanaReconciliationService } from "@/server/chain/reconciliation-service";
import { createSolanaRpcClient, type SolanaRpcClient } from "@/server/chain/rpc";
import { parseAttesterSecretKey, SolanaAttesterSigner } from "@/server/chain/solana-attester-signer";
import { SolanaTxBuilder } from "@/server/chain/tx-builder";
import type {
  ChainReader,
  ChainVerifier,
  TxBuilder,
} from "@/server/chain/ports";
import { SessionManager } from "@/server/auth/session-manager";
import { getServerEnv } from "@/server/env";
import { getPublicEnv } from "@hacka/shared/env.public";
import { StorageService } from "@/server/integrations/storage";
import type { AuditLog } from "@/server/ports/audit";
import type { CompaniesStore } from "@/server/ports/companies";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type { ContractsStore } from "@/server/ports/contracts";
import type { DocumentsStore } from "@/server/ports/documents";
import type { NoncesStore } from "@/server/ports/nonces";
import type { RateLimiter } from "@/server/ports/rate-limit";
import type { UsersStore } from "@/server/ports/users";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryConsortiaStore } from "@/server/ports/memory/consortia";
import { InMemoryContractsStore } from "@/server/ports/memory/contracts";
import { InMemoryDocumentsStore } from "@/server/ports/memory/documents";
import { MemoryNoncesStore } from "@/server/ports/memory/nonces";
import { MemoryRateLimiter } from "@/server/ports/memory/rate-limit";
import { MemoryUsersStore } from "@/server/ports/memory/users";
import { drizzleConsortiaStore } from "@/server/ports/drizzle/consortia";
import { drizzleContractsStore } from "@/server/ports/drizzle/contracts";
import { dbBacked, getAppDb } from "@/server/ports/drizzle/db";
import { DrizzleAuditLog } from "@/server/ports/drizzle/audit";
import { DrizzleCompaniesStore } from "@/server/ports/drizzle/companies";
import { DrizzleDocumentsStore } from "@/server/ports/drizzle/documents";
import { DrizzleNoncesStore } from "@/server/ports/drizzle/nonces";
import { DrizzleRateLimiter } from "@/server/ports/drizzle/rate-limit";
import { DrizzleUsersStore } from "@/server/ports/drizzle/users";
import { AuthService } from "@/server/services/auth.service";
import { CompanyService } from "@/server/services/company.service";
import {
  ConsortiumService,
  type ConsortiumReconciliationPort,
  type ConsortiumReconciliationSnapshot,
} from "@/server/services/consortium.service";
import {
  EmptyAttestationsReader,
  EmptyTendersReader,
  type AttestationsReader,
  type TendersReader,
} from "@/server/services/consortium.deps";
import {
  ContractService,
  type ContractAi,
  type ContractPdf,
} from "@/server/services/contract.service";
import { CryptoService } from "@/server/services/crypto.service";
import {
  DocumentService,
  type DocumentCrypto,
  type DocumentStorage,
} from "@/server/services/document.service";
import { TxConfirmationService } from "@/server/services/tx-confirmation.service";
import { VoiceService } from "@/server/services/voice.service";
import { FakeAttesterSigner } from "@/server/chain/attester-signer";
import type { AttesterSigner } from "@/server/ports/attester-signer";
import type { AttestationsStore } from "@/server/ports/attestations";
import { DrizzleAttestationsStore } from "@/server/ports/drizzle/attestations";
import { InMemoryAttestationsStore } from "@/server/ports/memory/attestations";
import { AttestationService } from "@/server/services/attestation.service";
// --- #19 tenders ---
import { AiService } from "@/server/ai/ai.service";
import { ScraperService } from "@/server/integrations/firecrawl";
import { ElevenLabsClient } from "@/server/integrations/elevenlabs";
import { PdfService } from "@/server/pdf/pdf.service";
import { DrizzleTendersStore } from "@/server/ports/drizzle/tenders";
import { InMemoryTendersStore } from "@/server/ports/memory/tenders";
import type { TendersStore } from "@/server/ports/tenders";
import {
  TenderService,
  type TenderScraper,
} from "@/server/services/tender.service";
// --- #23 pagos + faucet ---
import { SolanaTokenFaucet } from "@/server/integrations/solana-faucet";
import { DrizzlePaymentsStore } from "@/server/ports/drizzle/payments";
import { InMemoryPaymentsStore } from "@/server/ports/memory/payments";
import { FakeTokenFaucet } from "@/server/ports/memory/token-faucet";
import type { PaymentsStore } from "@/server/ports/payments";
import type { TokenFaucet } from "@/server/ports/token-faucet";
import { FaucetService, type SolanaCluster } from "@/server/services/faucet.service";
import {
  handleDistributePaymentConfirmed,
  PaymentService,
} from "@/server/services/payment.service";
// --- #29 matcheo / #28 yield ---
import { DrizzleConsortiumYieldReader } from "@/server/ports/drizzle/matching-readers";
import {
  InMemoryConsortiumYieldReader,
  TenderStoreReader,
  type ConsortiumYieldReader,
  type TenderReader,
} from "@/server/services/matching.deps";
import { MatchingService } from "@/server/services/matching.service";
import { YieldService } from "@/server/services/yield.service";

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
  attestationsStore: AttestationsStore;
  attesterSigner: AttesterSigner;
  tendersStore: TendersStore;
  scraperService: TenderScraper;
  aiService: AiService;
  // --- #20 consortia ---
  consortiaStore: ConsortiaStore;
  attestationsReader: AttestationsReader;
  tendersReader: TendersReader;
  // --- #19 contract ---
  contractsStore: ContractsStore;
  contractAi: ContractAi;
  contractPdf: ContractPdf;
  elevenLabs: ElevenLabsClient;
  // --- #23 pagos + faucet ---
  paymentsStore: PaymentsStore;
  tokenFaucet: TokenFaucet;
  solanaCluster: SolanaCluster;
  // --- #29/#28 ---
  tenderReader: TenderReader;
  consortiumYieldReader: ConsortiumYieldReader;
  simulatedApyBps: number;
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
      consortia: InMemoryConsortiaStore;
      contracts: InMemoryContractsStore;
    }
  | undefined;


let solanaChain:
  | {
      rpc: SolanaRpcClient;
      reader: SolanaChainReader;
      txBuilder: SolanaTxBuilder;
      verifier: SolanaChainVerifier;
      signer: SolanaAttesterSigner;
    }
  | undefined;
let reconciliationService: SolanaReconciliationService | undefined;

function chainAdapter(): "fake" | "solana" {
  try {
    return getServerEnv().CHAIN_ADAPTER;
  } catch (error) {
    // Si CHAIN_ADAPTER=solana la env inválida debe fallar ruidosamente. Si no
    // podemos parsear env en tests incompletos y no se pidió solana explícito,
    // preservamos FakeChain como default seguro.
    if (process.env.CHAIN_ADAPTER === "solana") throw error;
    return "fake";
  }
}

function getSolanaChain() {
  if (!solanaChain) {
    const env = getServerEnv();
    const programId = address(env.SOLANA_PROGRAM_ID);
    const rpc = createSolanaRpcClient({
      rpcUrl: env.SOLANA_RPC_URL,
      fallbackRpcUrl: env.SOLANA_RPC_URL_FALLBACK,
    });
    const reader = new SolanaChainReader(rpc, programId);
    solanaChain = {
      rpc,
      reader,
      txBuilder: new SolanaTxBuilder(rpc, reader, programId),
      verifier: new SolanaChainVerifier(rpc, programId),
      signer: new SolanaAttesterSigner(rpc, () => env.ATTESTER_SECRET_KEY),
    };
  }
  return solanaChain;
}

function getFakeChain(): FakeChain {
  if (!fakeSingleton) {
    fakeSingleton = new FakeChain();
  }
  return fakeSingleton;
}

export function getTxBuilder(): TxBuilder {
  return overrides.txBuilder ?? (chainAdapter() === "solana" ? getSolanaChain().txBuilder : getFakeChain());
}

export function getChainVerifier(): ChainVerifier {
  return overrides.chainVerifier ??
    (chainAdapter() === "solana" ? getSolanaChain().verifier : getFakeChain());
}

export function getChainReader(): ChainReader {
  return overrides.chainReader ??
    (chainAdapter() === "solana" ? getSolanaChain().reader : getFakeChain());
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
      consortia: new InMemoryConsortiaStore(),
      contracts: new InMemoryContractsStore(),
    };
  }
  return memoryStores;
}

// --- #6 adaptadores Drizzle (@hacka/db/repos) ---
let drizzleStores:
  | {
      users: DrizzleUsersStore;
      nonces: DrizzleNoncesStore;
      rateLimiter: DrizzleRateLimiter;
      audit: DrizzleAuditLog;
      companies: DrizzleCompaniesStore;
      documents: DrizzleDocumentsStore;
    }
  | undefined;

function getDrizzleStores() {
  if (!drizzleStores) {
    const db = getAppDb();
    drizzleStores = {
      users: new DrizzleUsersStore(db),
      nonces: new DrizzleNoncesStore(db),
      rateLimiter: new DrizzleRateLimiter(db),
      audit: new DrizzleAuditLog(db),
      companies: new DrizzleCompaniesStore(db),
      documents: new DrizzleDocumentsStore(db),
    };
  }
  return drizzleStores;
}

export function getUsersStore(): UsersStore {
  return (
    overrides.usersStore ??
    (dbBacked() ? getDrizzleStores().users : getMemoryStores().users)
  );
}

export function getNoncesStore(): NoncesStore {
  return (
    overrides.noncesStore ??
    (dbBacked() ? getDrizzleStores().nonces : getMemoryStores().nonces)
  );
}

export function getRateLimiter(): RateLimiter {
  return (
    overrides.rateLimiter ??
    (dbBacked()
      ? getDrizzleStores().rateLimiter
      : getMemoryStores().rateLimiter)
  );
}

export function getAuditLog(): AuditLog {
  return (
    overrides.auditLog ??
    (dbBacked() ? getDrizzleStores().audit : getMemoryStores().audit)
  );
}

export function getCompaniesStore(): CompaniesStore {
  return (
    overrides.companiesStore ??
    (dbBacked() ? getDrizzleStores().companies : getMemoryStores().companies)
  );
}

export function getDocumentsStore(): DocumentsStore {
  return (
    overrides.documentsStore ??
    (dbBacked() ? getDrizzleStores().documents : getMemoryStores().documents)
  );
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
let consortiumService: ConsortiumService | undefined;
let txConfirmationService: TxConfirmationService | undefined;

export function getAuthService(): AuthService {
  if (!authService) {
    const env = getServerEnv();
    authService = new AuthService({
      users: getUsersStore(),
      nonces: getNoncesStore(),
      sessions: new SessionManager(),
      audit: getAuditLog(),
      appUrl: getPublicEnv().NEXT_PUBLIC_APP_URL,
      attesterWallets: (() => {
        const configured = (env.ATTESTER_ADMIN_WALLETS ?? "")
          .split(",")
          .map((w) => w.trim())
          .filter(Boolean);
        if (configured.length > 0) return configured;
        // Demo Devnet: si no se configuró la lista explícita, la wallet que firma
        // las attestations (`ATTESTER_SECRET_KEY`) es la admin razonable. La pubkey
        // son los bytes 32..63 del keypair de Solana; nunca loguear el secreto.
        if (!env.ATTESTER_SECRET_KEY) return [];
        return [getBase58Decoder().decode(parseAttesterSecretKey(env.ATTESTER_SECRET_KEY).slice(32, 64))];
      })(),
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

// --- #16 attestations ---

let memoryAttestations: InMemoryAttestationsStore | undefined;
let drizzleAttestations: DrizzleAttestationsStore | undefined;
let fakeAttesterSigner: FakeAttesterSigner | undefined;
let attestationService: AttestationService | undefined;

export function getAttestationsStore(): AttestationsStore {
  if (overrides.attestationsStore) return overrides.attestationsStore;
  if (dbBacked()) {
    drizzleAttestations ??= new DrizzleAttestationsStore(getAppDb());
    return drizzleAttestations;
  }
  memoryAttestations ??= new InMemoryAttestationsStore();
  return memoryAttestations;
}

/**
 * Firmante del attester. Por ahora siempre el fake (registra la tx en la
 * FakeChain para que `verify` la encuentre). TODO(chain): SolanaAttesterSigner
 * cuando exista el cliente real.
 */
export function getAttesterSigner(): AttesterSigner {
  if (overrides.attesterSigner) return overrides.attesterSigner;
  if (chainAdapter() === "solana") return getSolanaChain().signer;
  if (!fakeAttesterSigner) {
    const verifier = getChainVerifier();
    fakeAttesterSigner = new FakeAttesterSigner(
      verifier instanceof FakeChain ? verifier : undefined,
    );
  }
  return fakeAttesterSigner;
}

export function getAttestationService(): AttestationService {
  attestationService ??= new AttestationService({
    attestations: getAttestationsStore(),
    companies: getCompaniesStore(),
    documents: getDocumentsStore(),
    documentService: getDocumentService(),
    txBuilder: getTxBuilder(),
    verifier: getChainVerifier(),
    signer: getAttesterSigner(),
    audit: getAuditLog(),
  });
  return attestationService;
}

function resetAttestations(full: boolean): void {
  attestationService = undefined;
  fakeAttesterSigner = undefined;
  if (full) {
    memoryAttestations = undefined;
    drizzleAttestations = undefined;
  }
}

// --- #19 tenders ---
let memoryTendersStore: InMemoryTendersStore | undefined;
let tenderService: TenderService | undefined;

export function getTendersStore(): TendersStore {
  if (overrides.tendersStore) return overrides.tendersStore;
  if (dbBacked()) return new DrizzleTendersStore();
  memoryTendersStore ??= new InMemoryTendersStore();
  return memoryTendersStore;
}

export function getScraperService(): TenderScraper {
  return overrides.scraperService ?? new ScraperService();
}

/** AiService completo: satisface TenderAi (#19) y el Pick<...,"proposeConsortia"> de #29. */
export function getAiService(): AiService {
  return overrides.aiService ?? new AiService();
}

export function getTenderService(): TenderService {
  tenderService ??= new TenderService(
    getTendersStore(),
    getScraperService(),
    getAiService(),
    getStorageService(),
  );
  return tenderService;
}

// --- #20 consortia ---

export function getConsortiaStore(): ConsortiaStore {
  return (
    overrides.consortiaStore ??
    (dbBacked() ? drizzleConsortiaStore() : getMemoryStores().consortia)
  );
}

/** Unificado con AttestationsStore (#16); overrideable en tests. */
export function getAttestationsReader(): AttestationsReader {
  if (overrides.attestationsReader) return overrides.attestationsReader;
  // En tests sin override: vacío (los tests de #20 seed-ean su reader).
  if (process.env.NODE_ENV === "test" && !overrides.attestationsStore) {
    return new EmptyAttestationsReader();
  }
  return {
    findActiveByCompany: (companyId) =>
      getAttestationsStore().findActiveByCompany(companyId),
  };
}

/** Unificado con TendersStore (#19); overrideable en tests. */
export function getTendersReader(): TendersReader {
  if (overrides.tendersReader) return overrides.tendersReader;
  if (process.env.NODE_ENV === "test" && !overrides.tendersStore) {
    return new EmptyTendersReader();
  }
  return {
    async findById(id) {
      const row = await getTendersStore().findById(id);
      if (!row) return null;
      return {
        id: row.id,
        title: row.title,
        requiredLocalBps: row.requiredLocalBps,
        requirements: row.requirements ?? {},
      };
    },
  };
}

export function getConsortiumService(): ConsortiumService {
  if (!consortiumService) {
    consortiumService = new ConsortiumService(
      getConsortiaStore(),
      getCompaniesStore(),
      getAttestationsReader(),
      getTendersReader(),
      getTxBuilder(),
      getAuditLog(),
      getContractsStore(),
      getUsersStore(),
      getConsortiumReconciliationPort(),
    );
  }
  return consortiumService;
}

// --- #19 contract ---

let contractService: ContractService | undefined;
let voiceService: VoiceService | undefined;
let memoryContractsStore: InMemoryContractsStore | undefined;

export function getContractsStore(): ContractsStore {
  if (overrides.contractsStore) return overrides.contractsStore;
  if (dbBacked()) return drizzleContractsStore();
  memoryContractsStore ??= getMemoryStores().contracts;
  return memoryContractsStore;
}

export function getContractAi(): ContractAi {
  return overrides.contractAi ?? getAiService();
}

export function getContractPdf(): ContractPdf {
  return overrides.contractPdf ?? new PdfService();
}

export function getElevenLabs(): ElevenLabsClient {
  return overrides.elevenLabs ?? new ElevenLabsClient();
}

export function getContractService(): ContractService {
  contractService ??= new ContractService(
    getContractsStore(),
    getConsortiaStore(),
    getCompaniesStore(),
    getTendersReader(),
    getContractAi(),
    getContractPdf(),
    getStorageService(),
  );
  return contractService;
}

export function getVoiceService(): VoiceService {
  voiceService ??= new VoiceService(
    getContractsStore(),
    getConsortiaStore(),
    getCompaniesStore(),
    getContractService(),
    getElevenLabs(),
    getStorageService(),
  );
  return voiceService;
}

export function getTxConfirmationService(): TxConfirmationService {
  if (!txConfirmationService) {
    txConfirmationService = new TxConfirmationService(
      getConsortiaStore(),
      getChainVerifier(),
      getAuditLog(),
    );
    registerPaymentTxHandlers(txConfirmationService);
  }
  return txConfirmationService;
}

// --- #23 pagos + faucet ---
let memoryPayments: InMemoryPaymentsStore | undefined;

export function getPaymentsStore(): PaymentsStore {
  if (overrides.paymentsStore) return overrides.paymentsStore;
  if (dbBacked()) return new DrizzlePaymentsStore(getAppDb());
  memoryPayments ??= new InMemoryPaymentsStore();
  return memoryPayments;
}

export function getSolanaCluster(): SolanaCluster {
  return overrides.solanaCluster ?? getServerEnv().SOLANA_CLUSTER;
}

export function getTokenFaucet(): TokenFaucet {
  if (overrides.tokenFaucet) return overrides.tokenFaucet;
  // Nunca red real en tests.
  if (process.env.NODE_ENV === "test") return new FakeTokenFaucet();
  const env = getServerEnv();
  return new SolanaTokenFaucet({
    rpcUrl: env.SOLANA_RPC_URL,
    usdcMint: getPublicEnv().NEXT_PUBLIC_USDC_MINT,
    mintAuthoritySecret: env.USDC_MINT_AUTHORITY_SECRET,
  });
}

export function getPaymentService(): PaymentService {
  return new PaymentService({
    payments: getPaymentsStore(),
    consortia: getConsortiaStore(),
    users: getUsersStore(),
    companies: getCompaniesStore(),
    txBuilder: getTxBuilder(),
    audit: getAuditLog(),
  });
}

export function getFaucetService(): FaucetService {
  return new FaucetService({
    faucet: getTokenFaucet(),
    cluster: () => getSolanaCluster(),
    audit: getAuditLog(),
  });
}

/** DISTRIBUTE_PAYMENT en TxConfirmationService (#20): entityId = paymentId. */
function registerPaymentTxHandlers(svc: TxConfirmationService): void {
  svc.registerTxHandler(
    "DISTRIBUTE_PAYMENT",
    async (ctx) => {
      await handleDistributePaymentConfirmed(ctx.event, {
        entityId: ctx.entityId,
        actorUserId: ctx.actor.userId,
      });
    },
    {
      entityType: "payment",
      async resolveConsortiumPda(paymentId) {
        const payment = await getPaymentsStore().findById(paymentId);
        if (!payment) return undefined;
        const consortium = await getConsortiaStore().findById(payment.consortiumId);
        return consortium?.consortiumPda ?? undefined;
      },
    },
  );
}


let consortiumReconciliationPort: ConsortiumReconciliationPort | undefined;

/**
 * Port acotado para verify público. Lee el último run targeted persistido y
 * cachea runs disparados por esta instancia (útil en dev/in-memory y en warm
 * serverless). `reconciliationRepo` aún no expone latestByEntity; acotamos el
 * scan a runs recientes, suficiente para el volumen de demo y sin tocar packages/db.
 */
function getConsortiumReconciliationPort(): ConsortiumReconciliationPort | undefined {
  if (chainAdapter() !== "solana") return undefined;
  if (!consortiumReconciliationPort) {
    const memorySnapshots = new Map<string, ConsortiumReconciliationSnapshot>();
    consortiumReconciliationPort = {
      async latestConsortiumSnapshot(consortiumId) {
        if (dbBacked()) {
          const rows = await reconciliationRepo(getAppDb()).listRecent(1_000);
          const row = rows.find(
            (candidate) =>
              candidate.scope === "consortium" &&
              candidate.entityId === consortiumId &&
              candidate.finishedAt != null,
          );
          if (row) {
            const snapshot = {
              mismatches: row.mismatches,
              finishedAt: row.finishedAt,
            };
            memorySnapshots.set(consortiumId, snapshot);
            return snapshot;
          }
        }
        return memorySnapshots.get(consortiumId) ?? null;
      },
      async reconcileConsortium(consortiumId) {
        const result = await getReconciliationService().reconcileConsortium(consortiumId);
        const snapshot = { mismatches: result.mismatches, finishedAt: new Date() };
        memorySnapshots.set(consortiumId, snapshot);
        return snapshot;
      },
    };
  }
  return consortiumReconciliationPort;
}

/** Servicio de reconciliación real. Solo existe en modo solana; en fake devuelve error ruidoso al usarlo. */
export function getReconciliationService(): SolanaReconciliationService {
  if (chainAdapter() !== "solana") {
    throw new Error("SolanaReconciliationService requiere CHAIN_ADAPTER=solana");
  }
  if (!reconciliationService) {
    const persistence = dbBacked()
      ? reconciliationRepo(getAppDb())
      : undefined;
    reconciliationService = new SolanaReconciliationService(
      getSolanaChain().reader,
      {
        consortia: getConsortiaStore(),
        companies: getCompaniesStore(),
        attestations: getAttestationsStore(),
        payments: getPaymentsStore(),
      },
      {
        expectedMint: process.env.NEXT_PUBLIC_USDC_MINT || undefined,
        persistence,
        currentRootHash: (companyId) => getDocumentService().currentRootHash(companyId),
      },
    );
  }
  return reconciliationService;
}

// --- #29 matcheo de socios / #28 yield simulado ---
let matchingMemory:
  | {
      consortia: InMemoryConsortiumYieldReader;
    }
  | undefined;
let drizzleConsortiumReader: DrizzleConsortiumYieldReader | undefined;
let matchingService: MatchingService | undefined;
let yieldService: YieldService | undefined;

function getMatchingMemory() {
  if (!matchingMemory) {
    matchingMemory = {
      consortia: new InMemoryConsortiumYieldReader(),
    };
  }
  return matchingMemory;
}

export function getTenderReader(): TenderReader {
  return overrides.tenderReader ?? new TenderStoreReader(getTendersStore());
}

export function getConsortiumYieldReader(): ConsortiumYieldReader {
  if (overrides.consortiumYieldReader) return overrides.consortiumYieldReader;
  if (dbBacked()) {
    drizzleConsortiumReader ??= new DrizzleConsortiumYieldReader();
    return drizzleConsortiumReader;
  }
  return getMatchingMemory().consortia;
}

export function getSimulatedApyBps(): number {
  if (overrides.simulatedApyBps !== undefined) return overrides.simulatedApyBps;
  try {
    return getServerEnv().SIMULATED_APY_BPS;
  } catch {
    return 500; // default de seguridad.md §7 si la env está incompleta
  }
}

export function getMatchingService(): MatchingService {
  matchingService ??= new MatchingService({
    companies: getCompaniesStore(),
    attestations: getAttestationsReader(),
    tenders: getTenderReader(),
    ai: getAiService(),
  });
  return matchingService;
}

export function getYieldService(): YieldService {
  yieldService ??= new YieldService({
    consortia: getConsortiumYieldReader(),
    companies: getCompaniesStore(),
    apyBps: getSimulatedApyBps,
  });
  return yieldService;
}

/** Inyecta dependencias en tests (o FakeChain custom). */
export function overrideContainer(partial: Partial<ContainerPorts>): void {
  overrides = { ...overrides, ...partial };
  resetAttestations(false);
  tenderService = undefined;
  matchingService = undefined;
  yieldService = undefined;
  authService = undefined;
  companyService = undefined;
  documentService = undefined;
  consortiumService = undefined;
  txConfirmationService = undefined;
  contractService = undefined;
  voiceService = undefined;
}

export function resetContainer(): void {
  overrides = {};
  resetAttestations(true);
  fakeSingleton = undefined;
  solanaChain = undefined;
  reconciliationService = undefined;
  consortiumReconciliationPort = undefined;
  memoryStores = undefined;
  memoryTendersStore = undefined;
  memoryContractsStore = undefined;
  drizzleStores = undefined;
  tenderService = undefined;
  memoryPayments = undefined;
  matchingMemory = undefined;
  drizzleConsortiumReader = undefined;
  matchingService = undefined;
  yieldService = undefined;
  authService = undefined;
  companyService = undefined;
  documentService = undefined;
  consortiumService = undefined;
  txConfirmationService = undefined;
  contractService = undefined;
  voiceService = undefined;
}
