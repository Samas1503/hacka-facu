import "server-only";

import type { AiService } from "@/server/ai/ai.service";
import {
  assertContractData,
  renderContract,
  type ContractData,
} from "@/server/contract/contract-template";
import { AppError } from "@/server/errors";
import type { StorageService } from "@/server/integrations/storage";
import { PdfService } from "@/server/pdf/pdf.service";
import type { CompaniesStore } from "@/server/ports/companies";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type {
  ContractApprovalRecord,
  ContractDraftRecord,
  ContractsStore,
} from "@/server/ports/contracts";
import type { TendersReader } from "@/server/services/consortium.deps";
import type { Actor } from "@/server/services/company.service";
import type {
  ApproveContractResponse,
  ContractVersionView,
  GetContractResponse,
} from "@hacka/shared/api/contracts";
import { maskCuit } from "@hacka/shared/cuit";
import { contractHash as hashPdf } from "@hacka/shared/hashing";

const USDC_DECIMALS = 6;
const USDC_BASE = BigInt(10) ** BigInt(USDC_DECIMALS);

export type ContractAi = Pick<AiService, "fillContract">;
export type ContractStorage = Pick<StorageService, "putPrivate" | "get">;
export type ContractPdf = Pick<PdfService, "render">;

/** Micro-USDC (bigint) → string decimal con 6 decimales. */
export function microToUsdcDecimal(micro: bigint): string {
  const whole = micro / USDC_BASE;
  const frac = (micro % USDC_BASE).toString().padStart(USDC_DECIMALS, "0");
  return `${whole}.${frac}`;
}

export function contractPdfPath(consortiumId: string, version: number): string {
  return `contracts/${consortiumId}/v${version}.pdf`;
}

/** Contrato Art. 1464: generar, aprobar, consultar y descargar (clases.md §2). */
export class ContractService {
  constructor(
    private readonly contracts: ContractsStore,
    private readonly consortia: ConsortiaStore,
    private readonly companies: CompaniesStore,
    private readonly tenders: TendersReader,
    private readonly ai: ContractAi,
    private readonly pdf: ContractPdf,
    private readonly storage: ContractStorage,
  ) {}

  async generate(
    consortiumId: string,
    actor: Actor,
  ): Promise<ContractVersionView> {
    const consortium = await this.requireConsortium(consortiumId);
    await this.assertActorMember(actor.userId, consortiumId);
    if (consortium.status !== "DRAFT") {
      throw new AppError(
        "CONFLICT",
        "Solo se genera contrato con el consorcio en DRAFT",
        409,
      );
    }

    const data = await this.buildContractData(consortiumId);
    const { result: fill, model, promptVersion } =
      await this.ai.fillContract(data);
    const contentMd = renderContract(data, fill);
    const pdfBytes = await this.pdf.render(contentMd);
    const sha256 = await hashPdf(pdfBytes);

    const previous = await this.contracts.findDraft(consortiumId);
    if (previous) {
      await this.contracts.clearApprovals(previous.id);
    }

    const version = (previous?.version ?? 0) + 1;
    const pdfBlobPath = contractPdfPath(consortiumId, version);
    await this.storage.putPrivate(pdfBlobPath, pdfBytes, "application/pdf");

    const draft = await this.contracts.createDraft({
      consortiumId,
      version,
      contentMd,
      pdfBlobPath,
      sha256,
      aiModel: model,
      promptVersion,
      createdBy: actor.userId,
    });

    // Una nueva versión deja el hash vigente del consorcio sin efecto hasta re-aprobar.
    if (consortium.contractHash || consortium.contractDraftId) {
      await this.consortia.update(consortiumId, {
        contractHash: null,
        contractDraftId: null,
      });
    }

    return this.toVersionView(draft, [], await this.memberCompanyIds(consortiumId));
  }

  async approve(
    consortiumId: string,
    version: number,
    actor: Actor,
  ): Promise<ApproveContractResponse> {
    const consortium = await this.requireConsortium(consortiumId);
    if (consortium.status !== "DRAFT") {
      throw new AppError(
        "CONFLICT",
        "Solo se aprueba contrato con el consorcio en DRAFT",
        409,
      );
    }

    const draft = await this.contracts.findDraft(consortiumId, version);
    if (!draft) {
      throw new AppError("NOT_FOUND", "Versión de contrato no encontrada");
    }
    if (draft.frozen) {
      throw new AppError("CONFLICT", "El contrato ya está congelado", 409);
    }

    const companyId = await this.actorMemberCompany(actor.userId, consortiumId);
    await this.contracts.approve(draft.id, companyId, actor.userId);

    const memberIds = await this.memberCompanyIds(consortiumId);
    const approvals = await this.contracts.listApprovals(draft.id);
    const approvedSet = new Set(approvals.map((a) => a.companyId));
    const allApproved = memberIds.every((id) => approvedSet.has(id));

    let frozen = false;
    let contractHash: string | null = draft.sha256;
    if (allApproved) {
      if (!draft.sha256) {
        throw new AppError("INTERNAL", "Draft sin sha256 al congelar");
      }
      await this.contracts.freeze(draft.id);
      await this.consortia.update(consortiumId, {
        contractDraftId: draft.id,
        contractHash: draft.sha256,
      });
      frozen = true;
      contractHash = draft.sha256;
    }

    return {
      version: draft.version,
      frozen,
      contractHash,
      approvals: approvals.map(toApprovalView),
      pendingCompanyIds: memberIds.filter((id) => !approvedSet.has(id)),
    };
  }

  async get(consortiumId: string, actor: Actor): Promise<GetContractResponse> {
    await this.requireConsortium(consortiumId);
    await this.assertActorMember(actor.userId, consortiumId);

    const drafts = await this.contracts.listDrafts(consortiumId);
    const memberIds = await this.memberCompanyIds(consortiumId);
    const versions: ContractVersionView[] = [];
    for (const d of drafts) {
      const approvals = await this.contracts.listApprovals(d.id);
      versions.push(this.toVersionView(d, approvals, memberIds));
    }

    const consortium = await this.consortia.findById(consortiumId);
    return {
      consortiumId,
      contractHash: consortium?.contractHash ?? null,
      contractDraftId: consortium?.contractDraftId ?? null,
      versions,
    };
  }

  async download(
    consortiumId: string,
    version: number,
    actor: Actor,
  ): Promise<{ bytes: Uint8Array; fileName: string; contentType: string }> {
    await this.requireConsortium(consortiumId);
    await this.assertActorMember(actor.userId, consortiumId);

    const draft = await this.contracts.findDraft(consortiumId, version);
    if (!draft?.pdfBlobPath) {
      throw new AppError("NOT_FOUND", "PDF de contrato no encontrado");
    }
    const bytes = await this.storage.get(draft.pdfBlobPath);
    return {
      bytes,
      fileName: `contrato-v${version}.pdf`,
      contentType: "application/pdf",
    };
  }

  /** Invalida contrato y aprobaciones tras cambiar socios/bps/aportes. */
  async invalidateForConsortium(consortiumId: string): Promise<void> {
    const drafts = await this.contracts.listDrafts(consortiumId);
    for (const d of drafts) {
      if (!d.frozen) {
        await this.contracts.clearApprovals(d.id);
      }
    }
    // También limpia aprobaciones del draft congelado vigente: el acuerdo cambió.
    const latest = await this.contracts.findDraft(consortiumId);
    if (latest) {
      await this.contracts.clearApprovals(latest.id);
    }
    await this.consortia.update(consortiumId, {
      contractHash: null,
      contractDraftId: null,
    });
  }

  async buildContractData(consortiumId: string): Promise<ContractData> {
    const consortium = await this.requireConsortium(consortiumId);
    const members = await this.consortia.listMembers(consortiumId);
    if (members.length < 2) {
      throw new AppError("VALIDATION", "Se necesitan al menos 2 socios");
    }
    if (!consortium.deadlineAt) {
      throw new AppError("VALIDATION", "El consorcio no tiene deadline");
    }
    if (!consortium.representativeCompanyId) {
      throw new AppError("VALIDATION", "Falta representante");
    }

    const tender = consortium.tenderId
      ? await this.tenders.findById(consortium.tenderId)
      : null;
    const reqs = (tender?.requirements ?? {}) as {
      miningCompany?: string;
      title?: string;
    };

    const companyRows = await Promise.all(
      members.map((m) => this.companies.findById(m.companyId)),
    );
    for (let i = 0; i < members.length; i++) {
      if (!companyRows[i]) {
        throw new AppError(
          "NOT_FOUND",
          `Empresa socia no encontrada: ${members[i].companyId}`,
        );
      }
    }

    const representative = companyRows.find(
      (c) => c!.id === consortium.representativeCompanyId,
    );
    if (!representative) {
      throw new AppError("VALIDATION", "Representante no es socio");
    }

    const data: ContractData = {
      consortiumName: consortium.name,
      tenderTitle: tender?.title ?? reqs.title ?? consortium.name,
      miningCompany: reqs.miningCompany ?? "Comitente",
      representativeName: representative.legalName,
      deadlineIso: consortium.deadlineAt.toISOString(),
      bidGuaranteePolicy: consortium.bidGuaranteePolicy,
      members: members.map((m, i) => {
        const c = companyRows[i]!;
        return {
          legalName: c.legalName,
          cuitMasked: maskCuit(c.cuit),
          isLocalJujuy: c.isLocalJujuy,
          shareBps: m.shareBps,
          fundAmountUsdc: microToUsdcDecimal(m.fundAmount),
        };
      }),
    };
    return assertContractData(data);
  }

  // --- helpers ---

  private async requireConsortium(id: string) {
    const c = await this.consortia.findById(id);
    if (!c) throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    return c;
  }

  private async memberCompanyIds(consortiumId: string): Promise<string[]> {
    const members = await this.consortia.listMembers(consortiumId);
    return members.map((m) => m.companyId);
  }

  private async assertActorMember(
    userId: string,
    consortiumId: string,
  ): Promise<void> {
    await this.actorMemberCompany(userId, consortiumId);
  }

  /** Empresa socia del actor en este consorcio (403 si no es miembro). */
  private async actorMemberCompany(
    userId: string,
    consortiumId: string,
  ): Promise<string> {
    const memberships = await this.companies.listByUser(userId);
    const memberIds = new Set(await this.memberCompanyIds(consortiumId));
    const hit = memberships.find((m) => memberIds.has(m.company.id));
    if (!hit) {
      throw new AppError(
        "FORBIDDEN",
        "Solo socios del consorcio pueden operar el contrato",
      );
    }
    return hit.company.id;
  }

  private toVersionView(
    draft: ContractDraftRecord,
    approvals: ContractApprovalRecord[],
    memberIds: string[],
  ): ContractVersionView {
    const approved = new Set(approvals.map((a) => a.companyId));
    return {
      id: draft.id,
      version: draft.version,
      sha256: draft.sha256,
      frozen: draft.frozen,
      aiModel: draft.aiModel,
      promptVersion: draft.promptVersion,
      createdAt: draft.createdAt.toISOString(),
      approvals: approvals.map(toApprovalView),
      pendingCompanyIds: memberIds.filter((id) => !approved.has(id)),
    };
  }
}

function toApprovalView(a: ContractApprovalRecord) {
  return {
    companyId: a.companyId,
    userId: a.userId,
    approvedAt: a.approvedAt.toISOString(),
  };
}
