import {
  TenderRequirementsSchema,
  type ConsortiumStatus,
  type TenderRequirements,
} from "@hacka/shared/domain";
import type { TendersStore } from "@/server/ports/tenders";
import type {
  ActiveAttestation,
  AttestationsReader,
} from "@/server/services/consortium.deps";

// ActiveAttestation / AttestationsReader: reexport del tipo canónico de
// consortium.deps (#20); MatchingService solo usa { expiresAt, isLocal }.
export type { ActiveAttestation, AttestationsReader };

// Interfaces mínimas de lectura para MatchingService (#29) y YieldService (#28).
// TenderReader y AttestationsReader son wrappers sobre TendersStore (#19) y
// AttestationsStore (#16); ConsortiumYieldReader queda hasta #20.

export interface TenderForMatching {
  id: string;
  deadline: Date | null;
  requirements: TenderRequirements;
}

export interface TenderReader {
  getRequirements(tenderId: string): Promise<TenderForMatching | null>;
}

export interface ConsortiumForYield {
  status: ConsortiumStatus;
  /** Fondo Común total en unidades mínimas USDC (6 decimales). */
  fundTotal: bigint;
  /** Momento en que el consorcio quedó SEALED (null si nunca). */
  sealedAt: Date | null;
  /** Momento en que dejó de inmovilizar el fondo (REFUNDED/CLOSED/LOST). */
  closedAt: Date | null;
  /** Empresas socias (para el chequeo de membresía, TODO(#20)). */
  memberCompanyIds: string[];
}

export interface ConsortiumYieldReader {
  getForYield(consortiumId: string): Promise<ConsortiumForYield | null>;
}

/** Defaults de requisitos para pliegos guardados con jsonb incompleto. */
export function normalizeRequirements(
  raw: unknown,
  fallback: { title: string; miningCompany: string | null; deadline: Date | null; requiredLocalBps: number },
): TenderRequirements {
  const base = {
    title: fallback.title,
    miningCompany: fallback.miningCompany ?? "",
    deadline: fallback.deadline ? fallback.deadline.toISOString() : null,
    requiredLocalBps: fallback.requiredLocalBps,
    minFleet: { trucks: 0, machines: 0 },
    requiredCertifications: [],
    requiredExperienceYears: 0,
    requiredServices: [],
    bidGuaranteePct: null,
    estimatedAmountUsd: null,
  };
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const merged = { ...base, ...obj };
  const parsed = TenderRequirementsSchema.safeParse(merged);
  return parsed.success ? parsed.data : TenderRequirementsSchema.parse(base);
}

// --- Wrappers sobre los stores definitivos ---

/** TenderReader sobre TendersStore (#19). */
export class TenderStoreReader implements TenderReader {
  constructor(private readonly store: TendersStore) {}

  async getRequirements(tenderId: string): Promise<TenderForMatching | null> {
    const row = await this.store.findById(tenderId);
    if (!row) return null;
    return {
      id: row.id,
      deadline: row.deadline,
      requirements: normalizeRequirements(row.requirements, row),
    };
  }
}

// --- Implementaciones en memoria (tests) ---

export class InMemoryTenderReader implements TenderReader {
  readonly tenders = new Map<string, TenderForMatching>();

  set(tender: TenderForMatching): void {
    this.tenders.set(tender.id, tender);
  }

  async getRequirements(tenderId: string): Promise<TenderForMatching | null> {
    return this.tenders.get(tenderId) ?? null;
  }
}

export class InMemoryAttestationsReader implements AttestationsReader {
  readonly byCompany = new Map<string, ActiveAttestation>();

  /** Tests: basta { expiresAt, isLocal }; el resto se completa con defaults. */
  set(
    companyId: string,
    att: Pick<ActiveAttestation, "expiresAt" | "isLocal"> &
      Partial<ActiveAttestation>,
  ): void {
    const now = new Date();
    this.byCompany.set(companyId, {
      id: companyId,
      companyId,
      attestationPda: "",
      rootHash: "",
      issuedAt: now,
      issuerWallet: "",
      status: "ACTIVE",
      txSignature: null,
      revokedReason: null,
      ...att,
    });
  }

  async findActiveByCompany(companyId: string): Promise<ActiveAttestation | null> {
    return this.byCompany.get(companyId) ?? null;
  }
}

export class InMemoryConsortiumYieldReader implements ConsortiumYieldReader {
  readonly consortia = new Map<string, ConsortiumForYield>();

  set(id: string, c: ConsortiumForYield): void {
    this.consortia.set(id, c);
  }

  async getForYield(consortiumId: string): Promise<ConsortiumForYield | null> {
    return this.consortia.get(consortiumId) ?? null;
  }
}
