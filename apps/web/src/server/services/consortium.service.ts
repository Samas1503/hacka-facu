import "server-only";

import type { TxBuilder, UnsignedTx } from "@/server/chain/ports";
import {
  deriveConsortiumPda,
  deriveFundVaultPda,
} from "@/server/chain/pda";
import { AppError } from "@/server/errors";
import type { AuditLog } from "@/server/ports/audit";
import type { CompaniesStore, CompanyRecord } from "@/server/ports/companies";
import type {
  ConsortiaStore,
  ConsortiumMemberRecord,
  ConsortiumRecord,
  ExpensePayee,
  NewConsortiumMember,
} from "@/server/ports/consortia";
import type { ContractsStore } from "@/server/ports/contracts";
import type {
  AttestationsReader,
  TendersReader,
} from "@/server/services/consortium.deps";
import type { Actor } from "@/server/services/company.service";
import type {
  CompatibilityResponse,
  ConsortiumDetail,
  ConsortiumSummary,
  PrepareTxResponse,
} from "@hacka/shared/api/consortia";
import type { VerifyResponse } from "@hacka/shared/api/verify";
import type { Capabilities, TenderRequirements } from "@hacka/shared/domain";
import { MAX_MEMBERS, REQUIRED_LOCAL_BPS } from "@hacka/shared/domain";
import { fromHex, sha256 } from "@hacka/shared/hashing";
import { getPublicEnv } from "@hacka/shared/env.public";

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MAX_DEADLINE_DAYS = 30;

export type TxAction =
  | "create"
  | "sign-fund"
  | "withdraw"
  | "refund"
  | "outcome"
  | "release"
  | "expense";

export interface CreateDraftInput {
  name: string;
  tenderId: string;
  members: Array<{ companyId: string; shareBps: number; fundAmount: string }>;
  representativeCompanyId: string;
  deadlineAt: string;
  bidGuaranteePolicy?: string;
  reserveBps?: number;
  expensePayees?: ExpensePayee[];
}

export interface UpdateDraftInput {
  name?: string;
  members?: Array<{ companyId: string; shareBps: number; fundAmount: string }>;
  representativeCompanyId?: string;
  deadlineAt?: string;
  bidGuaranteePolicy?: string | null;
  reserveBps?: number;
  expensePayees?: ExpensePayee[];
}

export interface PrepareTxOptions {
  awarded?: boolean;
}


export type ConsortiumReconciliationSnapshot = {
  mismatches: number;
  finishedAt: Date | null;
};

/** Lectura/ejecución de reconciliación para el verify público (checkeo-datos §6-§7). */
export interface ConsortiumReconciliationPort {
  latestConsortiumSnapshot(
    consortiumId: string,
  ): Promise<ConsortiumReconciliationSnapshot | null>;
  reconcileConsortium(
    consortiumId: string,
  ): Promise<ConsortiumReconciliationSnapshot>;
}

/** Consorcios: borrador, compatibilidad y prepare tx (clases.md §2). */
export class ConsortiumService {
  constructor(
    private readonly store: ConsortiaStore,
    private readonly companies: CompaniesStore,
    private readonly attestations: AttestationsReader,
    private readonly tenders: TendersReader,
    private readonly txBuilder: TxBuilder,
    private readonly audit: AuditLog,
    private readonly contracts?: ContractsStore,
    /** Opcional: habilita el listado ampliado para la minera demo (#23). */
    private readonly users?: {
      findById(id: string): Promise<{ isDemoMinera: boolean } | null>;
    },
    private readonly reconciliation?: ConsortiumReconciliationPort,
  ) {}

  async createDraft(
    actor: Actor & { wallet: string },
    input: CreateDraftInput,
  ): Promise<ConsortiumDetail> {
    const members = await this.validateMembersInput(input.members, input.representativeCompanyId);
    await this.assertActorInMembers(actor.userId, members.map((m) => m.companyId));
    this.validateDeadline(new Date(input.deadlineAt));
    this.validateReserve(input.reserveBps ?? 0, input.expensePayees ?? []);

    const fundTotal = members.reduce((s, m) => s + m.fundAmount, BigInt(0));
    const localShareBps = await this.computeLocalShareBps(members);

    const { consortium, members: saved } = await this.store.create(
      {
        name: input.name.trim(),
        tenderId: input.tenderId,
        onchainId: null,
        creatorWallet: null,
        consortiumPda: null,
        fundVault: null,
        representativeCompanyId: input.representativeCompanyId,
        status: "DRAFT",
        deadlineAt: new Date(input.deadlineAt),
        fundTotal,
        localShareBps,
        bidGuaranteePolicy: input.bidGuaranteePolicy ?? null,
        reserveBps: input.reserveBps ?? 0,
        reserveVault: null,
        expensePayees: input.expensePayees ?? [],
        contractDraftId: null,
        contractHash: null,
        tenderRefHash: null,
        createTx: null,
        outcomeTx: null,
        lastReconciledAt: null,
      },
      members,
    );

    await this.audit.log({
      action: "CONSORTIUM_DRAFT_CREATE",
      actorId: actor.userId,
      actorWallet: actor.wallet,
      entityType: "consortium",
      entityId: consortium.id,
    });

    return this.toDetail(consortium, saved);
  }

  async update(
    id: string,
    patch: UpdateDraftInput,
    actor: Actor & { wallet: string },
  ): Promise<ConsortiumDetail> {
    const consortium = await this.requireConsortium(id);
    await this.assertActorCanAccess(actor.userId, id);
    if (consortium.status !== "DRAFT") {
      throw new AppError(
        "CONFLICT",
        "Solo se puede editar un consorcio en DRAFT",
        409,
      );
    }

    let members = await this.store.listMembers(id);
    if (patch.members) {
      const next = await this.validateMembersInput(
        patch.members,
        patch.representativeCompanyId ?? consortium.representativeCompanyId!,
      );
      members = await this.store.replaceMembers(id, next);
    }

    if (patch.deadlineAt) {
      this.validateDeadline(new Date(patch.deadlineAt));
    }
    if (patch.reserveBps !== undefined || patch.expensePayees !== undefined) {
      this.validateReserve(
        patch.reserveBps ?? consortium.reserveBps,
        patch.expensePayees ?? consortium.expensePayees,
      );
    }

    const fundTotal = members.reduce((s, m) => s + m.fundAmount, BigInt(0));
    const localShareBps = await this.computeLocalShareBps(
      members.map((m) => ({
        companyId: m.companyId,
        shareBps: m.shareBps,
        fundAmount: m.fundAmount,
        memberWallet: m.memberWallet,
        position: m.position,
      })),
    );

    const membersChanged = Boolean(patch.members);
    const agreementTouched =
      membersChanged ||
      patch.representativeCompanyId !== undefined ||
      patch.deadlineAt !== undefined ||
      patch.bidGuaranteePolicy !== undefined ||
      patch.name !== undefined;

    const updated = await this.store.update(id, {
      name: patch.name?.trim(),
      representativeCompanyId: patch.representativeCompanyId,
      deadlineAt: patch.deadlineAt ? new Date(patch.deadlineAt) : undefined,
      bidGuaranteePolicy:
        patch.bidGuaranteePolicy === undefined
          ? undefined
          : patch.bidGuaranteePolicy,
      reserveBps: patch.reserveBps,
      expensePayees: patch.expensePayees,
      fundTotal,
      localShareBps,
      ...(agreementTouched
        ? { contractHash: null, contractDraftId: null }
        : {}),
    });
    if (!updated) throw new AppError("NOT_FOUND", "Consorcio no encontrado");

    if (agreementTouched && this.contracts) {
      const drafts = await this.contracts.listDrafts(id);
      for (const d of drafts) {
        await this.contracts.clearApprovals(d.id);
      }
    }

    await this.audit.log({
      action: "CONSORTIUM_DRAFT_UPDATE",
      actorId: actor.userId,
      actorWallet: actor.wallet,
      entityType: "consortium",
      entityId: id,
    });

    return this.toDetail(updated, members);
  }

  async get(
    id: string,
    actor: Actor,
  ): Promise<ConsortiumDetail> {
    const consortium = await this.requireConsortium(id);
    await this.assertActorCanAccess(actor.userId, id);
    const members = await this.store.listMembers(id);
    return this.toDetail(consortium, members);
  }

  async listForUser(
    userId: string,
    opts: { cursor?: string; limit?: number } = {},
  ): Promise<{ items: ConsortiumSummary[]; nextCursor: string | null }> {
    const limit = opts.limit ?? 50;
    const memberships = await this.companies.listByUser(userId);
    const companyIds = memberships.map((m) => m.company.id);
    const all = await this.store.listByCompanyIds(companyIds);

    let start = 0;
    if (opts.cursor) {
      const idx = all.findIndex((c) => c.id === opts.cursor);
      if (idx === -1) throw new AppError("VALIDATION", "Cursor inválido");
      start = idx + 1;
    }
    const page = all.slice(start, start + limit);
    return {
      items: page.map(toSummary),
      nextCursor:
        start + limit < all.length && page.length > 0
          ? page[page.length - 1].id
          : null,
    };
  }

  /**
   * Listado según el actor: los socios ven los consorcios de sus empresas;
   * la minera demo y el attester ven todos (no son miembros de ninguno pero
   * operan sobre ellos: la minera liquida certificados, el attester audita).
   */
  async listForActor(
    actor: Actor,
    opts: { cursor?: string; limit?: number } = {},
  ): Promise<{ items: ConsortiumSummary[]; nextCursor: string | null }> {
    let all = false;
    if (actor.role === "attester") {
      all = true;
    } else if (this.users) {
      const user = await this.users.findById(actor.userId);
      all = Boolean(user?.isDemoMinera);
    }
    if (!all || !this.store.listAll) {
      return this.listForUser(actor.userId, opts);
    }
    const limit = opts.limit ?? 50;
    const rows = await this.store.listAll();
    const sorted = [...rows].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    let start = 0;
    if (opts.cursor) {
      const idx = sorted.findIndex((c) => c.id === opts.cursor);
      if (idx === -1) throw new AppError("VALIDATION", "Cursor inválido");
      start = idx + 1;
    }
    const page = sorted.slice(start, start + limit);
    return {
      items: page.map(toSummary),
      nextCursor:
        start + limit < sorted.length && page.length > 0
          ? page[page.length - 1].id
          : null,
    };
  }

  async compatibility(id: string, actor: Actor): Promise<CompatibilityResponse> {
    const consortium = await this.requireConsortium(id);
    await this.assertActorCanAccess(actor.userId, id);
    const members = await this.store.listMembers(id);
    const deadline = consortium.deadlineAt ?? new Date();

    const memberViews: CompatibilityResponse["members"] = [];
    let localShareBps = 0;
    let attestationsOk = true;

    for (const m of members) {
      const company = await this.companies.findById(m.companyId);
      const att = await this.attestations.findActiveByCompany(m.companyId);
      const active =
        !!att &&
        att.status === "ACTIVE" &&
        att.expiresAt.getTime() > deadline.getTime();
      if (!active) attestationsOk = false;
      if (company?.isLocalJujuy && active) {
        localShareBps += m.shareBps;
      }
      memberViews.push({
        companyId: m.companyId,
        legalName: company?.legalName ?? "",
        isLocalJujuy: company?.isLocalJujuy ?? false,
        attestationActive: active,
        attestationExpiresAt: att?.expiresAt
          ? att.expiresAt.toISOString()
          : null,
      });
    }

    const tender = consortium.tenderId
      ? await this.tenders.findById(consortium.tenderId)
      : null;
    const requiredLocalBps =
      tender?.requiredLocalBps ?? REQUIRED_LOCAL_BPS;

    const { coveredRequirements, missingRequirements } =
      await this.compareRequirements(tender, members);

    return {
      consortiumId: id,
      localShareBps,
      requiredLocalBps,
      localOk: localShareBps >= requiredLocalBps,
      coveredRequirements,
      missingRequirements,
      attestationsOk,
      members: memberViews,
    };
  }

  async prepareTx(
    id: string,
    action: TxAction,
    actor: Actor & { wallet: string },
    opts: PrepareTxOptions = {},
  ): Promise<PrepareTxResponse> {
    if (action === "expense") {
      throw new AppError(
        "INTERNAL",
        "PAY_EXPENSE no implementado (P1)",
        501,
      );
    }

    const consortium = await this.requireConsortium(id);
    await this.assertActorCanAccess(actor.userId, id);
    const members = await this.store.listMembers(id);
    const now = new Date();

    switch (action) {
      case "create":
        return this.prepareCreate(consortium, members, actor);
      case "sign-fund":
        return this.prepareSignFund(consortium, members, actor, now);
      case "withdraw":
        return this.prepareWithdraw(consortium, members, actor);
      case "refund":
        return this.prepareRefund(consortium, members, actor, now);
      case "outcome":
        return this.prepareOutcome(consortium, members, actor, opts);
      case "release":
        return this.prepareRelease(consortium, members, actor);
      default:
        throw new AppError("VALIDATION", `Acción desconocida: ${action}`);
    }
  }

  /** Público: datos del QR sin CUIT completo. */
  async verifyPublic(pda: string): Promise<VerifyResponse> {
    const consortium = await this.store.findByPda(pda);
    if (!consortium) {
      throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    }
    const members = await this.store.listMembers(consortium.id);
    const { maskCuit } = await import("@hacka/shared/cuit");

    const memberViews = [];
    for (const m of members) {
      const company = await this.companies.findById(m.companyId);
      memberViews.push({
        wallet: m.memberWallet,
        shareBps: m.shareBps,
        isLocalJujuy: company?.isLocalJujuy ?? false,
        cuitMasked: company ? maskCuit(company.cuit) : null,
        legalName: company?.legalName ?? null,
        signed: m.signedAt != null,
        deposited: m.deposited.toString(),
      });
    }

    const txs = await this.store.listTxByEntity(consortium.id);
    const tender = consortium.tenderId
      ? await this.tenders.findById(consortium.tenderId)
      : null;

    // `chainVerified` describe reconciliación BD ↔ cadena, no el historial de
    // intentos de tx/confirm. En modo Solana usamos el último run persistido y,
    // si está viejo (>5min) o no hay snapshot recuperable, reconciliamos este
    // consorcio antes de responder (checkeo-datos.md §6).
    let effectiveConsortium = consortium;
    let snapshot = this.reconciliation
      ? await this.reconciliation.latestConsortiumSnapshot(consortium.id)
      : null;
    const reconciledAt = consortium.lastReconciledAt;
    const reconciliationAgeMs = reconciledAt
      ? Date.now() - reconciledAt.getTime()
      : Number.POSITIVE_INFINITY;
    if (
      this.reconciliation &&
      (!snapshot || !reconciledAt || reconciliationAgeMs > 5 * 60 * 1000)
    ) {
      snapshot = await this.reconciliation.reconcileConsortium(consortium.id);
      effectiveConsortium =
        (await this.store.findById(consortium.id)) ?? effectiveConsortium;
    }

    let mismatches: number;
    let chainVerified: boolean;
    if (snapshot) {
      mismatches = snapshot.mismatches;
      chainVerified = mismatches === 0 && effectiveConsortium.status !== "DRAFT";
    } else {
      // Fallback de desarrollo con FakeChain (sin reconciliation_runs reales).
      // En modo solana el puerto anterior siempre está cableado por container.
      mismatches = txs.filter((t) => t.status === "MISMATCH").length;
      chainVerified = mismatches === 0 && effectiveConsortium.status !== "DRAFT";
    }

    const lastReconciledAt =
      effectiveConsortium.lastReconciledAt ?? snapshot?.finishedAt ?? null;

    return {
      consortiumPda: effectiveConsortium.consortiumPda!,
      name: effectiveConsortium.name,
      tenderTitle: tender?.title ?? null,
      status: effectiveConsortium.status,
      fundTotal: effectiveConsortium.fundTotal.toString(),
      localShareBps: effectiveConsortium.localShareBps,
      contractHash: effectiveConsortium.contractHash,
      deadlineAt: effectiveConsortium.deadlineAt?.toISOString() ?? null,
      fundVault: effectiveConsortium.fundVault ?? null,
      bidGuaranteePolicy: effectiveConsortium.bidGuaranteePolicy ?? null,
      members: memberViews,
      txs: txs.map((t) => ({
        signature: t.signature,
        kind: t.kind,
        status: t.status,
        verifiedAt: t.verifiedAt.toISOString(),
      })),
      chainVerified,
      lastReconciledAt: lastReconciledAt?.toISOString() ?? null,
      mismatches,
    };
  }

  // --- prepare helpers ---

  private async prepareCreate(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
  ): Promise<PrepareTxResponse> {
    if (consortium.status !== "DRAFT") {
      throw new AppError("CONFLICT", "create exige estado DRAFT", 409);
    }
    if (!consortium.contractHash || !consortium.contractDraftId) {
      throw new AppError(
        "CONFLICT",
        "Contrato no aprobado: se requiere draft congelado con contract_hash",
        409,
      );
    }
    if (this.contracts) {
      const draft = await this.contracts.findDraftById(
        consortium.contractDraftId,
      );
      if (!draft?.frozen || draft.sha256 !== consortium.contractHash) {
        throw new AppError(
          "CONFLICT",
          "Contrato no congelado o hash no coincide con el draft",
          409,
        );
      }
    }

    const compat = await this.compatibility(consortium.id, actor);
    if (!compat.localOk || !compat.attestationsOk) {
      throw new AppError(
        "CONFLICT",
        "Compatibilidad insuficiente para create",
        409,
        { localOk: compat.localOk, attestationsOk: compat.attestationsOk },
      );
    }
    this.validateDeadline(consortium.deadlineAt!);
    const bpsSum = members.reduce((s, m) => s + m.shareBps, 0);
    if (bpsSum !== 10000) {
      throw new AppError("CONFLICT", "Σ share_bps debe ser 10000", 409);
    }

    const memberWallets = new Set(members.map((m) => m.memberWallet));
    if (!memberWallets.has(actor.wallet)) {
      throw new AppError(
        "FORBIDDEN",
        "El creador debe ser wallet de un miembro",
      );
    }

    const programId = getPublicEnv().NEXT_PUBLIC_PROGRAM_ID;
    const onchainId =
      consortium.onchainId ??
      (await this.store.nextOnchainId(actor.wallet));
    const consortiumPda = await deriveConsortiumPda(
      actor.wallet,
      onchainId,
      programId,
    );
    const fundVault = await deriveFundVaultPda(consortiumPda, programId);

    const sorted = [...members].sort((a, b) => a.position - b.position);
    const representativeIndex = sorted.findIndex(
      (m) => m.companyId === consortium.representativeCompanyId,
    );
    if (representativeIndex < 0) {
      throw new AppError("VALIDATION", "Representante no es miembro");
    }

    const tenderRefHash =
      consortium.tenderRefHash ??
      (await sha256(
        new TextEncoder().encode(consortium.tenderId ?? consortium.id),
      ));

    await this.store.update(consortium.id, {
      onchainId,
      creatorWallet: actor.wallet,
      consortiumPda,
      fundVault,
      tenderRefHash,
    });

    const unsignedTx = await this.txBuilder.createConsortium({
      creator: actor.wallet,
      id: onchainId,
      members: sorted.map((m) => ({
        wallet: m.memberWallet,
        shareBps: m.shareBps,
        fundAmount: m.fundAmount,
      })),
      representativeIndex,
      contractHash: fromHex(consortium.contractHash),
      tenderRefHash: fromHex(tenderRefHash),
      deadlineTs: BigInt(
        Math.floor(consortium.deadlineAt!.getTime() / 1000),
      ),
    });

    return {
      unsignedTx,
      kind: "CREATE_CONSORTIUM",
      entityId: consortium.id,
    };
  }

  private async prepareSignFund(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
    now: Date,
  ): Promise<PrepareTxResponse> {
    if (consortium.status !== "OPEN") {
      throw new AppError("CONFLICT", "sign-fund exige estado OPEN", 409);
    }
    if (!consortium.deadlineAt || now.getTime() > consortium.deadlineAt.getTime()) {
      throw new AppError("CONFLICT", "Deadline vencido", 409);
    }
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "Consorcio sin PDA", 409);
    }
    const member = members.find((m) => m.memberWallet === actor.wallet);
    if (!member) {
      throw new AppError("FORBIDDEN", "No sos miembro del consorcio", 403);
    }
    if (member.signedAt) {
      throw new AppError("CONFLICT", "Ya firmaste y fondeaste", 409);
    }

    const unsignedTx = await this.txBuilder.signAndFund({
      consortium: consortium.consortiumPda,
      member: actor.wallet,
    });
    return {
      unsignedTx,
      kind: "SIGN_AND_FUND",
      entityId: consortium.id,
    };
  }

  private async prepareWithdraw(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
  ): Promise<PrepareTxResponse> {
    if (consortium.status !== "OPEN") {
      throw new AppError("CONFLICT", "withdraw exige estado OPEN", 409);
    }
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "Consorcio sin PDA", 409);
    }
    const member = members.find((m) => m.memberWallet === actor.wallet);
    if (!member) {
      throw new AppError("FORBIDDEN", "No sos miembro del consorcio", 403);
    }
    if (!member.signedAt) {
      throw new AppError("CONFLICT", "Todavía no firmaste", 409);
    }

    const unsignedTx = await this.txBuilder.withdraw({
      consortium: consortium.consortiumPda,
      member: actor.wallet,
    });
    return { unsignedTx, kind: "WITHDRAW", entityId: consortium.id };
  }

  private async prepareRefund(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
    now: Date,
  ): Promise<PrepareTxResponse> {
    void members;
    if (consortium.status !== "OPEN") {
      throw new AppError("CONFLICT", "refund exige estado OPEN", 409);
    }
    if (!consortium.deadlineAt || now.getTime() <= consortium.deadlineAt.getTime()) {
      throw new AppError(
        "CONFLICT",
        "refund solo después del deadline",
        409,
      );
    }
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "Consorcio sin PDA", 409);
    }

    const unsignedTx = await this.txBuilder.refundIfExpired({
      consortium: consortium.consortiumPda,
      member: actor.wallet,
    });
    return { unsignedTx, kind: "REFUND_EXPIRED", entityId: consortium.id };
  }

  private async prepareOutcome(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
    opts: PrepareTxOptions,
  ): Promise<PrepareTxResponse> {
    if (consortium.status !== "SEALED") {
      throw new AppError("CONFLICT", "outcome exige estado SEALED", 409);
    }
    if (opts.awarded === undefined) {
      throw new AppError("VALIDATION", "awarded es requerido para outcome");
    }
    await this.assertRepresentative(consortium, members, actor);
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "Consorcio sin PDA", 409);
    }

    const unsignedTx = await this.txBuilder.setOutcome({
      consortium: consortium.consortiumPda,
      authority: actor.wallet,
      awarded: opts.awarded,
    });
    return { unsignedTx, kind: "SET_OUTCOME", entityId: consortium.id };
  }

  private async prepareRelease(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
  ): Promise<PrepareTxResponse> {
    if (consortium.status !== "AWARDED" && consortium.status !== "LOST") {
      throw new AppError(
        "CONFLICT",
        "release exige estado AWARDED o LOST",
        409,
      );
    }
    if (consortium.status === "AWARDED") {
      await this.assertRepresentative(consortium, members, actor);
    }
    if (!consortium.consortiumPda) {
      throw new AppError("CONFLICT", "Consorcio sin PDA", 409);
    }

    const unsignedTx = await this.txBuilder.releaseFund({
      consortium: consortium.consortiumPda,
      authority: actor.wallet,
    });
    return { unsignedTx, kind: "RELEASE_FUND", entityId: consortium.id };
  }

  // --- validation helpers ---

  private async validateMembersInput(
    input: Array<{ companyId: string; shareBps: number; fundAmount: string }>,
    representativeCompanyId: string,
  ): Promise<NewConsortiumMember[]> {
    if (input.length < 2 || input.length > MAX_MEMBERS) {
      throw new AppError(
        "VALIDATION",
        `Se requieren entre 2 y ${MAX_MEMBERS} socios`,
      );
    }
    const companyIds = new Set<string>();
    let bpsSum = 0;
    const out: NewConsortiumMember[] = [];

    for (let i = 0; i < input.length; i++) {
      const m = input[i];
      if (companyIds.has(m.companyId)) {
        throw new AppError("VALIDATION", "Empresa duplicada en miembros");
      }
      companyIds.add(m.companyId);
      if (m.shareBps <= 0) {
        throw new AppError("VALIDATION", "shareBps debe ser > 0");
      }
      bpsSum += m.shareBps;
      const fundAmount = BigInt(m.fundAmount);
      if (fundAmount <= BigInt(0)) {
        throw new AppError("VALIDATION", "fundAmount debe ser > 0");
      }
      const company = await this.companies.findById(m.companyId);
      if (!company) {
        throw new AppError("NOT_FOUND", `Empresa no encontrada: ${m.companyId}`);
      }
      if (!company.authorityWallet) {
        throw new AppError(
          "VALIDATION",
          `Empresa sin authorityWallet: ${m.companyId}`,
        );
      }
      out.push({
        companyId: m.companyId,
        memberWallet: company.authorityWallet,
        shareBps: m.shareBps,
        fundAmount,
        position: i,
      });
    }

    if (bpsSum !== 10000) {
      throw new AppError(
        "VALIDATION",
        "La suma de shareBps debe ser 10000",
      );
    }
    if (!companyIds.has(representativeCompanyId)) {
      throw new AppError(
        "VALIDATION",
        "El representante debe ser uno de los socios",
      );
    }
    return out;
  }

  private validateDeadline(deadline: Date): void {
    const now = Date.now();
    if (deadline.getTime() <= now) {
      throw new AppError("VALIDATION", "deadlineAt debe ser futuro");
    }
    if (deadline.getTime() > now + MAX_DEADLINE_DAYS * MS_PER_DAY) {
      throw new AppError(
        "VALIDATION",
        "deadlineAt no puede superar 30 días",
      );
    }
  }

  private validateReserve(reserveBps: number, payees: ExpensePayee[]): void {
    if (reserveBps < 0 || reserveBps > 3000) {
      throw new AppError("VALIDATION", "reserveBps debe estar entre 0 y 3000");
    }
    if (payees.length > 4) {
      throw new AppError("VALIDATION", "Máximo 4 expensePayees");
    }
    const wallets = new Set<string>();
    for (const p of payees) {
      if (wallets.has(p.wallet)) {
        throw new AppError("VALIDATION", "expensePayees duplicados");
      }
      wallets.add(p.wallet);
    }
    if (reserveBps > 0 && payees.length === 0) {
      throw new AppError(
        "VALIDATION",
        "expensePayees requerido si reserveBps > 0",
      );
    }
  }

  private async computeLocalShareBps(
    members: Array<{ companyId: string; shareBps: number }>,
  ): Promise<number> {
    let sum = 0;
    for (const m of members) {
      const company = await this.companies.findById(m.companyId);
      if (company?.isLocalJujuy) sum += m.shareBps;
    }
    return sum;
  }

  private async compareRequirements(
    tender: Awaited<ReturnType<TendersReader["findById"]>>,
    members: ConsortiumMemberRecord[],
  ): Promise<{
    coveredRequirements: string[];
    missingRequirements: string[];
  }> {
    if (!tender || !tender.requirements || Object.keys(tender.requirements).length === 0) {
      return {
        coveredRequirements: [],
        missingRequirements: ["sin información"],
      };
    }

    const req = tender.requirements as TenderRequirements;
    const caps: Capabilities[] = [];
    for (const m of members) {
      const c = await this.companies.findById(m.companyId);
      if (c) caps.push(c.capabilities ?? {});
    }

    const covered: string[] = [];
    const missing: string[] = [];

    if (req.minFleet) {
      const trucks = caps.reduce((s, c) => s + (c.fleet?.trucks ?? 0), 0);
      const machines = caps.reduce((s, c) => s + (c.fleet?.machines ?? 0), 0);
      if (trucks >= req.minFleet.trucks && machines >= req.minFleet.machines) {
        covered.push("minFleet");
      } else {
        missing.push("minFleet");
      }
    }

    if (req.requiredCertifications?.length) {
      const have = new Set(caps.flatMap((c) => c.certifications ?? []));
      const ok = req.requiredCertifications.every((x) => have.has(x));
      if (ok) covered.push("requiredCertifications");
      else missing.push("requiredCertifications");
    }

    if (req.requiredExperienceYears != null) {
      const maxExp = Math.max(0, ...caps.map((c) => c.experienceYears ?? 0));
      if (maxExp >= req.requiredExperienceYears) {
        covered.push("requiredExperienceYears");
      } else {
        missing.push("requiredExperienceYears");
      }
    }

    if (req.requiredServices?.length) {
      const have = new Set(caps.flatMap((c) => c.services ?? []));
      const ok = req.requiredServices.every((x) => have.has(x));
      if (ok) covered.push("requiredServices");
      else missing.push("requiredServices");
    }

    if (
      covered.length === 0 &&
      missing.length === 0 &&
      !req.minFleet &&
      !req.requiredCertifications?.length &&
      req.requiredExperienceYears == null &&
      !req.requiredServices?.length
    ) {
      return {
        coveredRequirements: [],
        missingRequirements: ["sin información"],
      };
    }

    return { coveredRequirements: covered, missingRequirements: missing };
  }

  private async assertActorInMembers(
    userId: string,
    companyIds: string[],
  ): Promise<void> {
    for (const companyId of companyIds) {
      if (await this.companies.isMember(companyId, userId)) return;
    }
    throw new AppError(
      "FORBIDDEN",
      "Debés ser miembro de alguna empresa del consorcio",
    );
  }

  private async assertActorCanAccess(
    userId: string,
    consortiumId: string,
  ): Promise<void> {
    const members = await this.store.listMembers(consortiumId);
    await this.assertActorInMembers(
      userId,
      members.map((m) => m.companyId),
    );
  }

  private async assertRepresentative(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
    actor: Actor & { wallet: string },
  ): Promise<void> {
    const rep = members.find(
      (m) => m.companyId === consortium.representativeCompanyId,
    );
    if (!rep || rep.memberWallet !== actor.wallet) {
      throw new AppError(
        "FORBIDDEN",
        "Solo el representante puede ejecutar esta acción",
      );
    }
  }

  private async requireConsortium(id: string): Promise<ConsortiumRecord> {
    const c = await this.store.findById(id);
    if (!c) throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    return c;
  }

  private async toDetail(
    consortium: ConsortiumRecord,
    members: ConsortiumMemberRecord[],
  ): Promise<ConsortiumDetail> {
    const memberViews = [];
    for (const m of [...members].sort((a, b) => a.position - b.position)) {
      const company = await this.companies.findById(m.companyId);
      memberViews.push({
        companyId: m.companyId,
        legalName: company?.legalName ?? "",
        memberWallet: m.memberWallet,
        shareBps: m.shareBps,
        fundAmount: m.fundAmount.toString(),
        position: m.position,
        isLocalJujuy: company?.isLocalJujuy ?? false,
        deposited: m.deposited.toString(),
        signedAt: m.signedAt?.toISOString() ?? null,
        signTx: m.signTx ?? null,
        refundTx: m.refundTx ?? null,
      });
    }
    const txs = (await this.store.listTxByEntity(consortium.id)).map((t) => ({
      signature: t.signature,
      kind: t.kind,
      status: t.status,
      verifiedAt: t.verifiedAt.toISOString(),
    }));
    return {
      ...toSummary(consortium),
      members: memberViews,
      contractHash: consortium.contractHash,
      tenderRefHash: consortium.tenderRefHash,
      bidGuaranteePolicy: consortium.bidGuaranteePolicy,
      lastReconciledAt: consortium.lastReconciledAt?.toISOString() ?? null,
      fundVault: consortium.fundVault ?? null,
      reserveVault: consortium.reserveVault ?? null,
      reserveBps: consortium.reserveBps,
      expensePayees: consortium.expensePayees ?? [],
      createTx: consortium.createTx ?? null,
      outcomeTx: consortium.outcomeTx ?? null,
      txs,
    };
  }
}

function toSummary(c: ConsortiumRecord): ConsortiumSummary {
  return {
    id: c.id,
    name: c.name,
    tenderId: c.tenderId!,
    status: c.status,
    representativeCompanyId: c.representativeCompanyId!,
    deadlineAt: c.deadlineAt!.toISOString(),
    fundTotal: c.fundTotal.toString(),
    localShareBps: c.localShareBps,
    consortiumPda: c.consortiumPda,
    createdAt: c.createdAt.toISOString(),
  };
}

/** Expuesto para tests que arman empresas. */
export type { CompanyRecord, UnsignedTx };
