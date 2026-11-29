import { describe, expect, it } from "vitest";

import type { SolanaChainReader } from "./chain-reader";
import { SolanaReconciliationService } from "./reconciliation-service";
import { InMemoryAttestationsStore } from "@/server/ports/memory/attestations";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { InMemoryConsortiaStore } from "@/server/ports/memory/consortia";
import { InMemoryPaymentsStore } from "@/server/ports/memory/payments";

function bytes(fill: number): Uint8Array {
  return new Uint8Array(32).fill(fill);
}

async function seedOpenConsortium(store: InMemoryConsortiaStore) {
  const deadlineAt = new Date("2027-01-01T00:00:00.000Z");
  return store.create(
    {
      id: "consortium-1",
      name: "UTE demo",
      tenderId: "tender-1",
      onchainId: BigInt(1),
      creatorWallet: "member-wallet",
      consortiumPda: "consortium-pda",
      fundVault: "fund-vault",
      representativeCompanyId: "company-1",
      status: "OPEN",
      deadlineAt,
      fundTotal: BigInt(1000),
      localShareBps: 10_000,
      bidGuaranteePolicy: null,
      reserveBps: 0,
      reserveVault: "reserve-vault",
      expensePayees: [],
      contractDraftId: null,
      contractHash: "ab".repeat(32),
      tenderRefHash: "cd".repeat(32),
      createTx: null,
      outcomeTx: null,
      lastReconciledAt: null,
    },
    [
      {
        companyId: "company-1",
        memberWallet: "member-wallet",
        shareBps: 10_000,
        fundAmount: BigInt(1000),
        position: 0,
        deposited: BigInt(1000),
      },
    ],
  );
}

function matchingChainReader(deadlineAt: Date): SolanaChainReader {
  return {
    getConsortium: async () => ({
      status: 0, // ConsortiumStatus.Open en el enum Anchor
      fundTotal: BigInt(1000),
      localShareBps: 10_000,
      reserveBps: 0,
      contractHash: bytes(0xab),
      tenderRefHash: bytes(0xcd),
      deadlineTs: BigInt(Math.floor(deadlineAt.getTime() / 1000)),
      members: [
        {
          authority: "member-wallet",
          shareBps: 10_000,
          fundAmount: BigInt(1000),
        },
      ],
      totalDistributed: BigInt(0),
      paymentsCount: 0,
    }),
    getVaultBalance: async () => BigInt(1000),
    getReserveVaultBalance: async () => BigInt(0),
    listPaymentReceipts: async () => [],
  } as unknown as SolanaChainReader;
}

describe("SolanaReconciliationService", () => {
  it("actualiza lastReconciledAt del consorcio después de una reconciliación exitosa", async () => {
    const consortia = new InMemoryConsortiaStore();
    const { consortium } = await seedOpenConsortium(consortia);
    const service = new SolanaReconciliationService(
      matchingChainReader(consortium.deadlineAt!),
      {
        consortia,
        companies: new InMemoryCompaniesStore(),
        attestations: new InMemoryAttestationsStore(),
        payments: new InMemoryPaymentsStore(),
      },
    );

    const result = await service.reconcileConsortium(consortium.id);

    expect(result.mismatches).toBe(0);
    expect((await consortia.findById(consortium.id))?.lastReconciledAt).toBeInstanceOf(Date);
  });
});
