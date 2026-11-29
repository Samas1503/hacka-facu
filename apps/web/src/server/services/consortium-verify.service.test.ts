import { describe, expect, it, vi } from "vitest";

import type { TxBuilder } from "@/server/chain/ports";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryConsortiaStore } from "@/server/ports/memory/consortia";
import type { NewConsortium } from "@/server/ports/consortia";
import {
  ConsortiumService,
  type ConsortiumReconciliationPort,
} from "./consortium.service";

const PDA = "EWLs8huXN2NmLZpHwMPGYPrVYXAbWPTft1WRACG9Lbht";
const WALLET = "4fYNw8V4h3d9FQJ9xk2n6jvTz9Y9v5h7L8xFQm9k6h1A";

async function seedConsortium(
  store: InMemoryConsortiaStore,
  companies: InMemoryCompaniesStore,
  overrides: Partial<NewConsortium> = {},
) {
  const company = await companies.create({
    legalName: "Minera Demo SA",
    cuit: "30599999999",
    cuitCommitment: "ab".repeat(32),
    rubro: "minería",
    isLocalJujuy: true,
    capabilities: {},
    authorityWallet: WALLET,
    status: "VERIFIED",
    consentAt: null,
    createdBy: "user-1",
  });
  const created = await store.create(
    {
      id: "consortium-1",
      name: "UTE demo",
      tenderId: "tender-1",
      onchainId: BigInt(1),
      creatorWallet: WALLET,
      consortiumPda: PDA,
      fundVault: "fund-vault",
      representativeCompanyId: company.id,
      status: "SEALED",
      deadlineAt: new Date("2027-01-01T00:00:00.000Z"),
      fundTotal: BigInt(8000),
      localShareBps: 10_000,
      bidGuaranteePolicy: null,
      reserveBps: 0,
      reserveVault: "reserve-vault",
      expensePayees: [],
      contractDraftId: null,
      contractHash: "cd".repeat(32),
      tenderRefHash: "ef".repeat(32),
      createTx: "create-tx",
      outcomeTx: null,
      lastReconciledAt: null,
      ...overrides,
    },
    [
      {
        companyId: company.id,
        memberWallet: WALLET,
        shareBps: 10_000,
        fundAmount: BigInt(8000),
        position: 0,
        signedAt: new Date("2026-11-28T23:00:00.000Z"),
        deposited: BigInt(8000),
      },
    ],
  );
  return { company, ...created };
}

function serviceFor(
  store: InMemoryConsortiaStore,
  companies: InMemoryCompaniesStore,
  reconciliation: ConsortiumReconciliationPort,
): ConsortiumService {
  return new ConsortiumService(
    store,
    companies,
    { findActiveByCompany: async () => null },
    { findById: async () => null },
    {} as TxBuilder,
    new MemoryAuditLog(),
    undefined,
    undefined,
    reconciliation,
  );
}

describe("ConsortiumService.verifyPublic chainVerified", () => {
  it("usa el resultado de reconciliación real y no el contador histórico de tx_log", async () => {
    const store = new InMemoryConsortiaStore();
    const companies = new InMemoryCompaniesStore();
    const reconciledAt = new Date();
    await seedConsortium(store, companies, { lastReconciledAt: reconciledAt });
    await store.insertTx({
      signature: "historical-mismatch-signature",
      kind: "CREATE_CONSORTIUM",
      entityType: "consortium",
      entityId: "consortium-1",
      actorUserId: "user-1",
      slot: null,
      status: "MISMATCH",
      event: { error: "bug de verifier ya corregido" },
    });
    const reconciliation: ConsortiumReconciliationPort = {
      latestConsortiumSnapshot: vi.fn(async () => ({
        mismatches: 0,
        finishedAt: reconciledAt,
      })),
      reconcileConsortium: vi.fn(async () => ({
        mismatches: 0,
        finishedAt: reconciledAt,
      })),
    };

    const response = await serviceFor(store, companies, reconciliation).verifyPublic(PDA);

    expect(response.chainVerified).toBe(true);
    expect(response.mismatches).toBe(0);
    expect(response.lastReconciledAt).toBe(reconciledAt.toISOString());
    expect(reconciliation.reconcileConsortium).not.toHaveBeenCalled();
  });

  it("expone mismatches de la última reconciliación aunque tx_log esté limpio", async () => {
    const store = new InMemoryConsortiaStore();
    const companies = new InMemoryCompaniesStore();
    const reconciledAt = new Date();
    await seedConsortium(store, companies, { lastReconciledAt: reconciledAt });
    const reconciliation: ConsortiumReconciliationPort = {
      latestConsortiumSnapshot: vi.fn(async () => ({
        mismatches: 2,
        finishedAt: reconciledAt,
      })),
      reconcileConsortium: vi.fn(async () => ({
        mismatches: 2,
        finishedAt: reconciledAt,
      })),
    };

    const response = await serviceFor(store, companies, reconciliation).verifyPublic(PDA);

    expect(response.chainVerified).toBe(false);
    expect(response.mismatches).toBe(2);
  });

  it("si la reconciliación está vieja o no existe la ejecuta antes de responder", async () => {
    const store = new InMemoryConsortiaStore();
    const companies = new InMemoryCompaniesStore();
    const { consortium } = await seedConsortium(store, companies, {
      lastReconciledAt: null,
    });
    const runAt = new Date("2026-11-29T00:00:00.000Z");
    const reconciliation: ConsortiumReconciliationPort = {
      latestConsortiumSnapshot: vi.fn(async () => null),
      reconcileConsortium: vi.fn(async (id: string) => {
        await store.update(id, { lastReconciledAt: runAt });
        return { mismatches: 0, finishedAt: runAt };
      }),
    };

    const response = await serviceFor(store, companies, reconciliation).verifyPublic(PDA);

    expect(reconciliation.reconcileConsortium).toHaveBeenCalledWith(consortium.id);
    expect(response.chainVerified).toBe(true);
    expect(response.mismatches).toBe(0);
    expect(response.lastReconciledAt).toBe(runAt.toISOString());
  });
});
