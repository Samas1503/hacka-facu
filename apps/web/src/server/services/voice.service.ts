import "server-only";

import { deterministicFill } from "@/server/ai/ai.service";
import { AppError } from "@/server/errors";
import {
  buildVoiceSummaryText,
  DEMO_VOICE_SUMMARY_PATH,
  ElevenLabsClient,
  ElevenLabsError,
} from "@/server/integrations/elevenlabs";
import type { StorageService } from "@/server/integrations/storage";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type { ContractsStore } from "@/server/ports/contracts";
import type { Actor } from "@/server/services/company.service";
import { ContractService } from "@/server/services/contract.service";
import type { VoiceSummaryResponse } from "@hacka/shared/api/contracts";

export type VoiceTts = Pick<ElevenLabsClient, "tts" | "isConfigured">;
export type VoiceStorage = Pick<StorageService, "putPrivate" | "get">;

export function voiceBlobPath(
  consortiumId: string,
  contractHash: string,
): string {
  return `voice/${consortiumId}/${contractHash}.mp3`;
}

/** Resumen de voz del contrato vigente (ElevenLabs + caché Blob). */
export class VoiceService {
  constructor(
    private readonly contracts: ContractsStore,
    private readonly consortia: ConsortiaStore,
    private readonly companies: {
      listByUser: (
        userId: string,
      ) => Promise<Array<{ company: { id: string } }>>;
    },
    private readonly contractService: ContractService,
    private readonly tts: VoiceTts,
    private readonly storage: VoiceStorage,
  ) {}

  async summary(
    consortiumId: string,
    actor: Actor,
  ): Promise<VoiceSummaryResponse> {
    await this.assertMember(actor.userId, consortiumId);
    const consortium = await this.consortia.findById(consortiumId);
    if (!consortium) {
      throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    }
    if (!consortium.contractHash || !consortium.contractDraftId) {
      throw new AppError(
        "CONFLICT",
        "No hay contrato congelado para resumir",
        409,
      );
    }

    const cached = await this.contracts.getVoiceSummary(
      consortiumId,
      consortium.contractHash,
    );
    if (cached) {
      return {
        url: `/api/consortia/${consortiumId}/voice-summary`,
        fallback: false,
      };
    }

    const draft = await this.contracts.findDraftById(
      consortium.contractDraftId,
    );
    if (!draft?.sha256 || draft.sha256 !== consortium.contractHash) {
      throw new AppError(
        "CONFLICT",
        "El draft congelado no coincide con contract_hash",
        409,
      );
    }

    let audio: Uint8Array | null = null;
    try {
      if (this.tts.isConfigured()) {
        const data = await this.contractService.buildContractData(consortiumId);
        const fill = deterministicFill(data);
        const text = buildVoiceSummaryText({
          consortiumName: data.consortiumName,
          members: data.members.map((m) => {
            const entry = fill.resumenObligaciones.find(
              (o) =>
                o.companyName.toLowerCase() === m.legalName.toLowerCase(),
            );
            return {
              legalName: m.legalName,
              shareBps: m.shareBps,
              obligaciones: entry?.obligaciones ?? ["cumplir el pliego"],
            };
          }),
        });
        audio = await this.tts.tts(text);
      }
    } catch (err) {
      if (!(err instanceof ElevenLabsError)) {
        console.warn("[VoiceService] TTS falló:", err);
      }
      audio = null;
    }

    if (!audio) {
      return { url: DEMO_VOICE_SUMMARY_PATH, fallback: true };
    }

    const path = voiceBlobPath(consortiumId, consortium.contractHash);
    await this.storage.putPrivate(path, audio, "audio/mpeg");
    await this.contracts.putVoiceSummary(
      consortiumId,
      consortium.contractHash,
      path,
    );

    return {
      url: `/api/consortia/${consortiumId}/voice-summary`,
      fallback: false,
    };
  }

  /** Stream del mp3 cacheado (Blob privado). */
  async stream(
    consortiumId: string,
    actor: Actor,
  ): Promise<{ bytes: Uint8Array; contentType: string }> {
    await this.assertMember(actor.userId, consortiumId);
    const consortium = await this.consortia.findById(consortiumId);
    if (!consortium?.contractHash) {
      throw new AppError("NOT_FOUND", "Resumen de voz no disponible");
    }
    const cached = await this.contracts.getVoiceSummary(
      consortiumId,
      consortium.contractHash,
    );
    if (!cached) {
      throw new AppError("NOT_FOUND", "Resumen de voz no generado");
    }
    const bytes = await this.storage.get(cached.blobPath);
    return { bytes, contentType: "audio/mpeg" };
  }

  private async assertMember(
    userId: string,
    consortiumId: string,
  ): Promise<void> {
    const memberships = await this.companies.listByUser(userId);
    const members = await this.consortia.listMembers(consortiumId);
    const set = new Set(members.map((m) => m.companyId));
    if (!memberships.some((m) => set.has(m.company.id))) {
      throw new AppError(
        "FORBIDDEN",
        "Solo socios del consorcio pueden oír el resumen",
      );
    }
  }
}
