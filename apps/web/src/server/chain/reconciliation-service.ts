import "server-only";

import { AppError } from "@/server/errors";
import type { AttestationsStore } from "@/server/ports/attestations";
import type { CompaniesStore } from "@/server/ports/companies";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type { PaymentsStore } from "@/server/ports/payments";
import type { SolanaChainReader } from "./chain-reader";

export type ReconciliationResult = {
  scope: "all" | "consortium" | "company";
  entityId: string | null;
  checked: number;
  mismatches: number;
  report: Record<string, unknown>;
};

type Mismatch = {
  check: string;
  entity: string;
  expected: unknown;
  actual: unknown;
  severity: "critical" | "warning";
};

export type ReconciliationPersistence = {
  startRun(input: {
    scope: "all" | "consortium" | "company";
    entityId?: string | null;
  }): Promise<{ id: string }>;
  finishRun(
    id: string,
    result: { checked: number; mismatches: number; report?: unknown; finishedAt?: Date },
  ): Promise<unknown>;
};

function hex(bytes: unknown): string | null {
  if (bytes instanceof Uint8Array) {
    return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  }
  return typeof bytes === "string" ? bytes.toLowerCase() : null;
}

function eqBigInt(a: unknown, b: bigint): boolean {
  try {
    return BigInt(a as bigint | number | string) === b;
  } catch {
    return false;
  }
}

function add(
  mismatches: Mismatch[],
  condition: boolean,
  check: string,
  entity: string,
  expected: unknown,
  actual: unknown,
  severity: "critical" | "warning" = "critical",
): void {
  if (!condition) mismatches.push({ check, entity, expected, actual, severity });
}

const STATUS_BY_ENUM = ["OPEN", "SEALED", "AWARDED", "LOST", "REFUNDED", "CLOSED"] as const;

/** Reconciliación BD ↔ chain. Es read-only: reporta, nunca “arregla” DB ni chain. */
export class SolanaReconciliationService {
  constructor(
    private readonly reader: SolanaChainReader,
    private readonly stores: {
      consortia: ConsortiaStore;
      companies: CompaniesStore;
      attestations: AttestationsStore;
      payments: PaymentsStore;
    },
    private readonly options: {
      expectedMint?: string | undefined;
      persistence?: ReconciliationPersistence | undefined;
      currentRootHash?: ((companyId: string) => Promise<string | null>) | undefined;
    } = {},
  ) {}

  async reconcileConsortium(id: string): Promise<ReconciliationResult> {
    return this.execute("consortium", id, async () => this.checkConsortium(id));
  }

  async reconcileCompany(id: string): Promise<ReconciliationResult> {
    return this.execute("company", id, async () => this.checkCompany(id));
  }

  async reconcileAll(): Promise<ReconciliationResult> {
    if (!this.stores.consortia.listAll) {
      throw new AppError(
        "VALIDATION",
        "El store activo no implementa listAll para reconciliación global",
      );
    }
    return this.execute("all", null, async () => {
      const consortia = await this.stores.consortia.listAll!();
      let checked = 0;
      const mismatches: Mismatch[] = [];
      for (const consortium of consortia) {
        const result = await this.checkConsortium(consortium.id);
        checked += result.checked;
        mismatches.push(...result.mismatches);
      }
      // Además audita attestations activas/históricas por empresa listada en BD.
      const companies = await this.stores.companies.list({}, { limit: 500 });
      for (const company of companies.items) {
        const result = await this.checkCompany(company.id);
        checked += result.checked;
        mismatches.push(...result.mismatches);
      }
      return { checked, mismatches };
    });
  }

  private async execute(
    scope: "all" | "consortium" | "company",
    entityId: string | null,
    run: () => Promise<{ checked: number; mismatches: Mismatch[] }>,
  ): Promise<ReconciliationResult> {
    const persisted = this.options.persistence
      ? await this.options.persistence.startRun({ scope, entityId })
      : null;
    try {
      const outcome = await run();
      const report = {
        scope,
        entityId,
        mismatches: outcome.mismatches,
        generatedAt: new Date().toISOString(),
        notes: [
          "PDFs/Blob no se re-leen aquí: se comparan hashes persistidos/esperados.",
          "Privacy scan y auto-fix/backfill completo quedan como TODO operativo deliberado.",
        ],
      };
      if (persisted) {
        await this.options.persistence!.finishRun(persisted.id, {
          checked: outcome.checked,
          mismatches: outcome.mismatches.length,
          report,
        });
      }
      return {
        scope,
        entityId,
        checked: outcome.checked,
        mismatches: outcome.mismatches.length,
        report,
      };
    } catch (error) {
      if (persisted) {
        await this.options.persistence!.finishRun(persisted.id, {
          checked: 0,
          mismatches: 1,
          report: {
            scope,
            entityId,
            fatal: error instanceof Error ? error.message : String(error),
          },
        });
      }
      throw error;
    }
  }

  private async checkConsortium(id: string): Promise<{ checked: number; mismatches: Mismatch[] }> {
    const result = await this.checkConsortiumState(id);
    // La columna alimenta el umbral de 5 minutos de /verify/:pda (checkeo-datos §6).
    // Se actualiza tanto en corridas targeted como cuando reconcileAll pasa por este consorcio.
    await this.stores.consortia.update(id, { lastReconciledAt: new Date() });
    return result;
  }

  private async checkConsortiumState(id: string): Promise<{ checked: number; mismatches: Mismatch[] }> {
    const db = await this.stores.consortia.findById(id);
    if (!db) throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    if (!db.consortiumPda) {
      return {
        checked: 1,
        mismatches:
          db.status === "DRAFT"
            ? []
            : [{
                check: "consortium.pda_missing",
                entity: id,
                expected: "consortium_pda persistida",
                actual: null,
                severity: "critical" as const,
              }],
      };
    }
    const chain = await this.reader.getConsortium(db.consortiumPda);
    const membersDb = (await this.stores.consortia.listMembers(id)).sort(
      (a, b) => a.position - b.position,
    );
    const payments = await this.stores.payments.listByConsortium(id);
    const expenses = await this.stores.payments.listExpenses(id);
    const mismatches: Mismatch[] = [];
    if (!chain) {
      return {
        checked: 1,
        mismatches: [{
          check: "consortium.exists",
          entity: id,
          expected: "cuenta on-chain existente",
          actual: null,
          severity: "critical" as const,
        }],
      };
    }

    let checked = 1;
    const chainMembers = Array.isArray(chain.members) ? chain.members : [];
    const chainStatus = STATUS_BY_ENUM[Number(chain.status)] ?? String(chain.status);
    add(mismatches, chainStatus === db.status, "consortium.status", id, db.status, chainStatus);
    add(mismatches, eqBigInt(chain.fundTotal, db.fundTotal), "consortium.fund_total", id, String(db.fundTotal), String(chain.fundTotal));
    add(mismatches, Number(chain.localShareBps) === db.localShareBps, "consortium.local_share_bps", id, db.localShareBps, chain.localShareBps);
    add(mismatches, Number(chain.reserveBps) === db.reserveBps, "consortium.reserve_bps", id, db.reserveBps, chain.reserveBps);
    add(mismatches, hex(chain.contractHash) === db.contractHash?.toLowerCase(), "consortium.contract_hash", id, db.contractHash, hex(chain.contractHash));
    add(mismatches, hex(chain.tenderRefHash) === db.tenderRefHash?.toLowerCase(), "consortium.tender_ref_hash", id, db.tenderRefHash, hex(chain.tenderRefHash));
    if (db.deadlineAt) {
      add(
        mismatches,
        Math.abs(Number(chain.deadlineTs) - Math.floor(db.deadlineAt.getTime() / 1000)) <= 1,
        "consortium.deadline_ts",
        id,
        Math.floor(db.deadlineAt.getTime() / 1000),
        Number(chain.deadlineTs),
      );
    }
    if (this.options.expectedMint) {
      add(mismatches, chain.mint === this.options.expectedMint, "config.mint", id, this.options.expectedMint, chain.mint);
    }
    checked += 7;

    add(mismatches, chainMembers.length === membersDb.length, "members.count", id, membersDb.length, chainMembers.length);
    checked++;
    const count = Math.min(chainMembers.length, membersDb.length);
    for (let index = 0; index < count; index++) {
      const onchain = chainMembers[index] as Record<string, unknown>;
      const local = membersDb[index]!;
      add(mismatches, onchain.authority === local.memberWallet, "members.order_wallet", `${id}:${index}`, local.memberWallet, onchain.authority);
      add(mismatches, Number(onchain.shareBps) === local.shareBps, "members.share_bps", `${id}:${index}`, local.shareBps, onchain.shareBps);
      add(mismatches, eqBigInt(onchain.fundAmount, local.fundAmount), "members.fund_amount", `${id}:${index}`, String(local.fundAmount), String(onchain.fundAmount));
      checked += 3;
    }

    // Invariante operativo del fund vault. En estados terminales liberados/refundados
    // el saldo correcto es cero; antes de eso debería ser la suma de depósitos.
    const depositedSum = membersDb.reduce((sum, member) => sum + member.deposited, BigInt(0));
    const expectedVault = db.status === "AWARDED" || db.status === "REFUNDED" || db.status === "CLOSED" ? BigInt(0) : depositedSum;
    const vaultBalance = await this.reader.getVaultBalance(db.consortiumPda);
    add(mismatches, vaultBalance === expectedVault, "fund_vault.balance", id, String(expectedVault), String(vaultBalance));
    checked++;

    const confirmed = payments.filter((payment) => payment.status === "CONFIRMED");
    const receipts = await this.reader.listPaymentReceipts(db.consortiumPda);
    const gross = confirmed.reduce((sum, payment) => sum + payment.amount, BigInt(0));
    add(mismatches, eqBigInt(chain.totalDistributed, gross), "payments.total_distributed", id, String(gross), String(chain.totalDistributed));
    add(mismatches, Number(chain.paymentsCount) === confirmed.length, "payments.count_db", id, confirmed.length, Number(chain.paymentsCount));
    add(mismatches, receipts.length === confirmed.length, "payments.count_receipts", id, confirmed.length, receipts.length);
    checked += 3;

    const receiptByHash = new Map<string, Record<string, unknown>[]>();
    for (const receipt of receipts) {
      const key = hex(receipt.referenceHash) ?? "<invalid>";
      receiptByHash.set(key, [...(receiptByHash.get(key) ?? []), receipt]);
    }
    for (const [referenceHash, rows] of receiptByHash) {
      add(mismatches, rows.length === 1, "payments.duplicate_reference", id, 1, rows.length);
      if (rows.length !== 1) continue;
      const payment = confirmed.find((candidate) => candidate.referenceHash.toLowerCase() === referenceHash);
      add(mismatches, Boolean(payment), "payments.receipt_missing_db", id, referenceHash, null);
      if (payment) {
        const receipt = rows[0]!;
        add(mismatches, eqBigInt(receipt.amount, payment.amount), "payments.receipt_amount", payment.id, String(payment.amount), String(receipt.amount));
        add(mismatches, eqBigInt(receipt.fee, payment.feeAmount), "payments.receipt_fee", payment.id, String(payment.feeAmount), String(receipt.fee));
        add(mismatches, eqBigInt(receipt.reserve, payment.reserveAmount), "payments.receipt_reserve", payment.id, String(payment.reserveAmount), String(receipt.reserve));
        add(mismatches, receipt.payer === payment.payerWallet, "payments.receipt_payer", payment.id, payment.payerWallet, receipt.payer);
        checked += 4;
      }
    }

    const reserveIn = confirmed.reduce((sum, payment) => sum + payment.reserveAmount, BigInt(0));
    const reserveOut = expenses.reduce((sum, expense) => sum + expense.amount, BigInt(0));
    const expectedReserve = reserveIn - reserveOut;
    const actualReserve = await this.reader.getReserveVaultBalance(db.consortiumPda);
    add(mismatches, actualReserve === expectedReserve, "reserve_vault.balance", id, String(expectedReserve), String(actualReserve), "warning");
    checked++;

    return { checked, mismatches };
  }

  private async checkCompany(id: string): Promise<{ checked: number; mismatches: Mismatch[] }> {
    const company = await this.stores.companies.findById(id);
    if (!company) throw new AppError("NOT_FOUND", "Empresa no encontrada");
    if (!company.authorityWallet) return { checked: 0, mismatches: [] };
    const chain = await this.reader.getAttestation(company.authorityWallet);
    const active = await this.stores.attestations.findActiveByCompany(id);
    const mismatches: Mismatch[] = [];
    let checked = 1;
    add(mismatches, Boolean(chain) === Boolean(active), "attestation.active_exists", id, Boolean(active), Boolean(chain));
    if (!chain || !active) return { checked, mismatches };

    add(mismatches, active.attestationPda === chain.attestationPda, "attestation.pda", id, active.attestationPda, chain.attestationPda);
    add(mismatches, hex(chain.rootHash) === active.rootHash.toLowerCase(), "attestation.root_hash", id, active.rootHash, hex(chain.rootHash));
    add(mismatches, chain.issuer === active.issuerWallet, "attestation.issuer", id, active.issuerWallet, chain.issuer);
    add(mismatches, Boolean(chain.isLocal) === active.isLocal, "attestation.is_local", id, active.isLocal, chain.isLocal);
    add(mismatches, hex(chain.cuitCommitment) === company.cuitCommitment.toLowerCase(), "attestation.cuit_commitment", id, company.cuitCommitment, hex(chain.cuitCommitment));
    add(
      mismatches,
      Math.abs(Number(chain.expiresAt) - Math.floor(active.expiresAt.getTime() / 1000)) <= 1,
      "attestation.expires_at",
      id,
      Math.floor(active.expiresAt.getTime() / 1000),
      Number(chain.expiresAt),
    );
    add(mismatches, chain.revoked !== true, "attestation.revoked", id, false, chain.revoked);
    checked += 7;

    if (this.options.currentRootHash) {
      const expectedRoot = await this.options.currentRootHash(id);
      add(mismatches, expectedRoot?.toLowerCase() === active.rootHash.toLowerCase(), "attestation.root_hash_stale", id, expectedRoot, active.rootHash, "warning");
      checked++;
    }
    return { checked, mismatches };
  }
}
