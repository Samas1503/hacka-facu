import "server-only";

import type { Session } from "@/server/auth/session";
import type { TxBuilder, VerifiedEvent } from "@/server/chain/ports";
import { getPaymentService } from "@/server/container";
import { AppError } from "@/server/errors";
import type { AuditLog } from "@/server/ports/audit";
import type { CompaniesStore } from "@/server/ports/companies";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type { PaymentsStore, PaymentWithShares } from "@/server/ports/payments";
import type { UsersStore } from "@/server/ports/users";
import type { ConsortiumStatus } from "@hacka/shared/domain";
import type {
  ListPaymentsResponse,
  PaymentSplitPreview,
  PaymentView,
  PreparePaymentRequest,
  PreparePaymentResponse,
} from "@hacka/shared/api/payments";
import { fromHex, referenceHash, toHex } from "@hacka/shared/hashing";
import { computeSplit, PLATFORM_FEE_BPS } from "./split";

export type PaymentActor = Pick<Session, "userId" | "wallet" | "role">;

/** Vista mínima del consorcio (ConsortiaStore de #20) que necesitan los cobros. */
interface PaymentConsortium {
  id: string;
  status: ConsortiumStatus;
  consortiumPda: string | null;
  reserveBps: number;
  /** Ordenados por position. */
  members: Array<{
    companyId: string;
    memberWallet: string;
    shareBps: number;
    position: number;
  }>;
}

export interface PaymentServiceDeps {
  payments: PaymentsStore;
  consortia: ConsortiaStore;
  users: UsersStore;
  companies: CompaniesStore;
  txBuilder: TxBuilder;
  audit: AuditLog;
  feeBps?: number;
}

export interface ConfirmContext {
  /** paymentId (lo que devolvió prepare como `entityId`). */
  entityId?: string;
  actorUserId?: string | null;
}

export interface PaymentConfirmResult {
  payment: PaymentWithShares;
  alreadyConfirmed: boolean;
}

// --- parseo defensivo del evento (datos on-chain = no confiables) ---

function asBigint(v: unknown): bigint | null {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" && Number.isSafeInteger(v)) return BigInt(v);
  if (typeof v === "string" && /^[0-9]+$/.test(v)) return BigInt(v);
  return null;
}

function asHash(v: unknown): string | null {
  if (typeof v === "string" && /^[0-9a-fA-F]{64}$/.test(v)) return v.toLowerCase();
  if (v instanceof Uint8Array && v.length === 32) return toHex(v);
  if (
    Array.isArray(v) &&
    v.length === 32 &&
    v.every((b) => Number.isInteger(b) && b >= 0 && b <= 255)
  ) {
    return toHex(Uint8Array.from(v as number[]));
  }
  return null;
}

function pick(data: Record<string, unknown>, ...keys: string[]): unknown {
  for (const k of keys) {
    if (data[k] !== undefined) return data[k];
  }
  return undefined;
}

function mismatch(message: string, details?: unknown): AppError {
  return new AppError("CHAIN_MISMATCH", message, 422, details);
}

export class PaymentService {
  private readonly feeBps: number;

  constructor(private readonly deps: PaymentServiceDeps) {
    this.feeBps = deps.feeBps ?? PLATFORM_FEE_BPS;
  }

  /** POST /consortia/:id/payments/prepare — rol minera demo (o attester). */
  async prepare(
    consortiumId: string,
    input: PreparePaymentRequest,
    actor: PaymentActor,
  ): Promise<PreparePaymentResponse> {
    if (!(await this.isMineraOrAttester(actor))) {
      throw new AppError("FORBIDDEN", "Solo la minera demo puede registrar cobros");
    }
    const amount = asBigint(input.amount);
    if (amount === null || amount <= BigInt(0)) {
      throw new AppError("VALIDATION", "amount debe ser > 0");
    }
    const reference = input.reference.trim();
    if (!reference) throw new AppError("VALIDATION", "reference requerida");

    const consortium = await this.requireConsortium(consortiumId);
    if (consortium.status !== "AWARDED") {
      throw new AppError("CONFLICT", "El consorcio no está adjudicado (AWARDED)", 409, {
        status: consortium.status,
      });
    }
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "El consorcio no tiene PDA on-chain");
    }

    const refHash = await referenceHash(consortiumId, reference);
    const existing = await this.deps.payments.findByConsortiumAndRefHash(
      consortiumId,
      refHash,
    );
    if (existing?.status === "CONFIRMED") {
      throw new AppError("CONFLICT", "Ese certificado ya fue cobrado", 409, {
        paymentId: existing.id,
      });
    }

    const preview = this.preview(consortium, amount);
    const payment = await this.deps.payments.createPrepared({
      consortiumId,
      reference,
      referenceHash: refHash,
      amount,
      feeAmount: BigInt(preview.fee),
      reserveAmount: BigInt(preview.reserve),
      payerWallet: actor.wallet,
    });

    const unsignedTx = await this.deps.txBuilder.distributePayment({
      consortium: consortium.consortiumPda,
      payer: actor.wallet,
      amount,
      referenceHash: fromHex(refHash),
    });

    await this.deps.audit.log({
      action: "PAYMENT_PREPARED",
      actorId: actor.userId,
      actorWallet: actor.wallet,
      entityType: "payment",
      entityId: payment.id,
      metadata: { consortiumId, amount: amount.toString(), referenceHash: refHash },
    });

    return {
      unsignedTx,
      kind: "DISTRIBUTE_PAYMENT",
      entityId: payment.id,
      paymentId: payment.id,
      referenceHash: refHash,
      amount: amount.toString(),
      preview,
    };
  }

  /** GET /consortia/:id/payments — miembros, minera demo o attester. */
  async list(consortiumId: string, actor: PaymentActor): Promise<ListPaymentsResponse> {
    const consortium = await this.requireConsortium(consortiumId);
    if (!(await this.canRead(consortium, actor))) {
      throw new AppError("FORBIDDEN", "No sos miembro del consorcio");
    }
    const payments = await this.deps.payments.listByConsortium(consortiumId);
    const names = new Map<string, string>();
    const legalName = async (companyId: string) => {
      if (!names.has(companyId)) {
        const c = await this.deps.companies.findById(companyId);
        names.set(companyId, c?.legalName ?? "");
      }
      return names.get(companyId)!;
    };
    const bpsOf = new Map(consortium.members.map((m) => [m.companyId, m.shareBps]));

    const items: PaymentView[] = [];
    for (const p of payments) {
      const shares = [];
      for (const s of p.shares) {
        shares.push({
          companyId: s.companyId,
          legalName: await legalName(s.companyId),
          shareBps: bpsOf.get(s.companyId) ?? 0,
          amount: s.amount.toString(),
          wallet: s.memberWallet,
        });
      }
      items.push({
        id: p.id,
        consortiumId: p.consortiumId,
        reference: p.reference,
        referenceHash: p.referenceHash,
        amount: p.amount.toString(),
        feeAmount: p.feeAmount.toString(),
        reserveAmount: p.reserveAmount.toString(),
        payerWallet: p.payerWallet,
        status: p.status,
        txSignature: p.txSignature,
        confirmedAt: p.confirmedAt?.toISOString() ?? null,
        shares,
      });
    }
    return { items };
  }

  /**
   * Handler de `DISTRIBUTE_PAYMENT` para TxConfirmationService (#20).
   * Idempotente: si la firma ya confirmó este pago, devuelve lo guardado.
   * Valida que el evento coincida con el pago preparado (consorcio,
   * referencia, monto y payer) y guarda shares + CONFIRMED de forma atómica.
   */
  async handleConfirmed(
    event: VerifiedEvent,
    ctx: ConfirmContext = {},
  ): Promise<PaymentConfirmResult> {
    if (event.kind !== "DISTRIBUTE_PAYMENT") {
      throw mismatch("TxKind no es DISTRIBUTE_PAYMENT", { kind: event.kind });
    }
    const data = event.data ?? {};
    const eventRefHash = asHash(pick(data, "referenceHash", "reference_hash"));
    const eventAmount = asBigint(pick(data, "amount"));
    const eventPda = event.accounts?.consortium;
    if (!eventRefHash || eventAmount === null || !eventPda) {
      throw mismatch("Evento PaymentDistributed incompleto");
    }

    // Idempotencia por firma.
    const bySig = await this.deps.payments.findByTxSignature(event.signature);
    if (bySig) {
      if (ctx.entityId && bySig.id !== ctx.entityId) {
        throw new AppError("CONFLICT", "La firma ya confirmó otro pago", 409);
      }
      return {
        payment: await this.withShares(bySig.consortiumId, bySig.id),
        alreadyConfirmed: true,
      };
    }

    let payment = ctx.entityId ? await this.deps.payments.findById(ctx.entityId) : null;
    if (!payment && !ctx.entityId) {
      const byPda = await this.deps.consortia.findByPda(eventPda);
      if (byPda) {
        payment = await this.deps.payments.findByConsortiumAndRefHash(
          byPda.id,
          eventRefHash,
        );
      }
    }
    if (!payment) throw new AppError("NOT_FOUND", "Pago preparado no encontrado");

    if (payment.status === "CONFIRMED") {
      throw new AppError("CONFLICT", "El pago ya fue confirmado con otra transacción", 409, {
        paymentId: payment.id,
      });
    }

    const consortium = await this.requireConsortium(payment.consortiumId);
    if (consortium.consortiumPda !== eventPda) {
      throw mismatch("El evento es de otro consorcio", {
        expected: consortium.consortiumPda,
        actual: eventPda,
      });
    }
    if (eventRefHash !== payment.referenceHash) {
      throw mismatch("La referencia del evento no coincide con el pago preparado");
    }
    if (eventAmount !== payment.amount) {
      throw mismatch("El monto del evento no coincide con el pago preparado", {
        expected: payment.amount.toString(),
        actual: eventAmount.toString(),
      });
    }
    const eventPayer = event.accounts?.payer;
    if (eventPayer && eventPayer !== payment.payerWallet) {
      throw mismatch("El payer del evento no coincide con el pago preparado");
    }

    const members = [...consortium.members].sort((a, b) => a.position - b.position);
    const computed = computeSplit({
      amount: payment.amount,
      feeBps: this.feeBps,
      reserveBps: consortium.reserveBps,
      members,
    });

    // La cadena manda: si el evento trae fee/reserve/shares se usan esos,
    // validando que cuadren exacto con el monto.
    const rawShares = pick(data, "shares");
    let fee = asBigint(pick(data, "fee")) ?? computed.fee;
    let reserve = asBigint(pick(data, "reserve")) ?? BigInt(0);
    let shares: bigint[] = computed.shares;
    if (Array.isArray(rawShares)) {
      const parsed = rawShares.map(asBigint);
      if (parsed.length !== members.length || parsed.some((s) => s === null)) {
        throw mismatch("Las shares del evento no coinciden con los miembros");
      }
      shares = parsed as bigint[];
    } else {
      fee = computed.fee;
      reserve = computed.reserve;
    }
    const total = fee + reserve + shares.reduce((a, b) => a + b, BigInt(0));
    if (total !== payment.amount) {
      throw mismatch("El reparto del evento no cuadra con el monto");
    }

    const confirmed = await this.deps.payments.confirm(payment.id, {
      txSignature: event.signature,
      amount: payment.amount,
      feeAmount: fee,
      reserveAmount: reserve,
      confirmedAt: event.blockTime ? new Date(event.blockTime * 1000) : new Date(),
      shares: members.map((m, i) => ({
        companyId: m.companyId,
        memberWallet: m.memberWallet,
        amount: shares[i],
      })),
    });
    if (!confirmed) throw new AppError("NOT_FOUND", "Pago preparado no encontrado");

    await this.deps.audit.log({
      action: "PAYMENT_CONFIRMED",
      actorId: ctx.actorUserId ?? null,
      entityType: "payment",
      entityId: payment.id,
      metadata: {
        consortiumId: payment.consortiumId,
        signature: event.signature,
        amount: payment.amount.toString(),
      },
    });
    return { payment: confirmed, alreadyConfirmed: false };
  }

  // --- helpers ---

  private preview(consortium: PaymentConsortium, amount: bigint): PaymentSplitPreview {
    const members = [...consortium.members].sort((a, b) => a.position - b.position);
    let split;
    try {
      split = computeSplit({
        amount,
        feeBps: this.feeBps,
        reserveBps: consortium.reserveBps,
        members,
      });
    } catch (err) {
      throw new AppError("CONFLICT", `Reparto inválido: ${(err as Error).message}`);
    }
    return {
      feeBps: this.feeBps,
      reserveBps: consortium.reserveBps,
      fee: split.fee.toString(),
      reserve: split.reserve.toString(),
      distributable: split.distributable.toString(),
      shares: members.map((m, i) => ({
        companyId: m.companyId,
        wallet: m.memberWallet,
        shareBps: m.shareBps,
        position: m.position,
        amount: split.shares[i].toString(),
      })),
    };
  }

  private async requireConsortium(id: string): Promise<PaymentConsortium> {
    const c = await this.deps.consortia.findById(id);
    if (!c) throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    const members = await this.deps.consortia.listMembers(id);
    return {
      id: c.id,
      status: c.status,
      consortiumPda: c.consortiumPda,
      reserveBps: c.reserveBps,
      members: members
        .map((m) => ({
          companyId: m.companyId,
          memberWallet: m.memberWallet,
          shareBps: m.shareBps,
          position: m.position,
        }))
        .sort((a, b) => a.position - b.position),
    };
  }

  private async isMineraOrAttester(actor: PaymentActor): Promise<boolean> {
    if (actor.role === "attester") return true;
    const user = await this.deps.users.findById(actor.userId);
    return Boolean(user?.isDemoMinera);
  }

  private async canRead(consortium: PaymentConsortium, actor: PaymentActor): Promise<boolean> {
    if (await this.isMineraOrAttester(actor)) return true;
    for (const m of consortium.members) {
      if (await this.deps.companies.isMember(m.companyId, actor.userId)) return true;
    }
    return false;
  }

  private async withShares(consortiumId: string, paymentId: string): Promise<PaymentWithShares> {
    const all = await this.deps.payments.listByConsortium(consortiumId);
    const p = all.find((x) => x.id === paymentId);
    if (!p) throw new AppError("NOT_FOUND", "Pago no encontrado");
    return p;
  }
}

/** Handler de DISTRIBUTE_PAYMENT; se registra en TxConfirmationService desde el container. */
export function handleDistributePaymentConfirmed(
  event: VerifiedEvent,
  ctx?: ConfirmContext,
): Promise<PaymentConfirmResult> {
  return getPaymentService().handleConfirmed(event, ctx);
}
