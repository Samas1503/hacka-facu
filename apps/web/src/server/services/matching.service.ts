import "server-only";
import type { AiService, MatchCandidate } from "@/server/ai/ai.service";
import type { MatchProposal } from "@/server/ai/schemas";
import { MAX_MATCH_PROPOSALS } from "@/server/ai/schemas";
import { AppError } from "@/server/errors";
import type { CompaniesStore, CompanyRecord } from "@/server/ports/companies";
import {
  MAX_MEMBERS,
  REQUIRED_LOCAL_BPS,
  type TenderRequirements,
} from "@hacka/shared/domain";
import type {
  MatchChecklistItem,
  MatchProposalView,
  MatchResponse,
} from "@hacka/shared/api/matching";
import type { AttestationsReader, TenderReader } from "./matching.deps";

// Matcheo de socios (arquitectura.md §3.6, issue #29). No persiste nada.

export const TOTAL_BPS = 10_000;
export const MIN_MEMBERS = 2;
const BPS_STEP = 100;

type RequirementKind = "service" | "certification" | "fleetTrucks" | "fleetMachines" | "experience";

export interface Requirement {
  key: string;
  kind: RequirementKind;
  label: string;
  /** Valor normalizado (servicio/certificación) o mínimo numérico. */
  value: string | number;
}

export interface Candidate {
  company: CompanyRecord;
  isLocal: boolean;
  /** Claves de requisitos que la empresa aporta por sí sola. */
  covers: Set<string>;
}

/** Normaliza textos para comparar: minúsculas, sin tildes, espacios colapsados. */
export function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Lista de requisitos comparables con `companies.capabilities` (mismas unidades). */
export function buildRequirements(req: TenderRequirements): Requirement[] {
  const out: Requirement[] = [];
  const seen = new Set<string>();
  const push = (r: Requirement) => {
    if (!seen.has(r.key)) {
      seen.add(r.key);
      out.push(r);
    }
  };
  for (const s of req.requiredServices) {
    const v = normalizeText(s);
    if (v) push({ key: `service:${v}`, kind: "service", label: `Servicio: ${s.trim()}`, value: v });
  }
  for (const c of req.requiredCertifications) {
    const v = normalizeText(c);
    if (v) push({ key: `cert:${v}`, kind: "certification", label: `Certificación: ${c.trim()}`, value: v });
  }
  if (req.minFleet.trucks > 0) {
    push({ key: "fleet:trucks", kind: "fleetTrucks", label: `Flota: ≥ ${req.minFleet.trucks} camiones`, value: req.minFleet.trucks });
  }
  if (req.minFleet.machines > 0) {
    push({ key: "fleet:machines", kind: "fleetMachines", label: `Flota: ≥ ${req.minFleet.machines} máquinas`, value: req.minFleet.machines });
  }
  if (req.requiredExperienceYears > 0) {
    push({
      key: "experience",
      kind: "experience",
      label: `Experiencia: ≥ ${req.requiredExperienceYears} años`,
      value: req.requiredExperienceYears,
    });
  }
  return out;
}

/**
 * Requisitos que aporta una empresa sola. La flota se suma entre socios, así que
 * cualquier camión/máquina cuenta como aporte; experiencia exige el mínimo.
 */
export function companyCovers(company: CompanyRecord, reqs: Requirement[]): Set<string> {
  const caps = company.capabilities ?? {};
  const services = new Set((caps.services ?? []).map(normalizeText));
  const certs = new Set((caps.certifications ?? []).map(normalizeText));
  const covers = new Set<string>();
  for (const r of reqs) {
    switch (r.kind) {
      case "service":
        if (services.has(r.value as string)) covers.add(r.key);
        break;
      case "certification":
        if (certs.has(r.value as string)) covers.add(r.key);
        break;
      case "fleetTrucks":
        if ((caps.fleet?.trucks ?? 0) > 0) covers.add(r.key);
        break;
      case "fleetMachines":
        if ((caps.fleet?.machines ?? 0) > 0) covers.add(r.key);
        break;
      case "experience":
        if ((caps.experienceYears ?? 0) >= (r.value as number)) covers.add(r.key);
        break;
    }
  }
  return covers;
}

/** Checklist ✓/✗ de un consorcio: flota agregada, el resto por al menos un socio. */
export function buildChecklist(members: Candidate[], reqs: Requirement[]): MatchChecklistItem[] {
  return reqs.map((r) => {
    let coveredBy: string[];
    let covered: boolean;
    if (r.kind === "fleetTrucks" || r.kind === "fleetMachines") {
      const field = r.kind === "fleetTrucks" ? "trucks" : "machines";
      const contributors = members.filter((m) => (m.company.capabilities?.fleet?.[field] ?? 0) > 0);
      const total = contributors.reduce((acc, m) => acc + (m.company.capabilities?.fleet?.[field] ?? 0), 0);
      coveredBy = contributors.map((m) => m.company.id);
      covered = total >= (r.value as number);
    } else {
      coveredBy = members.filter((m) => m.covers.has(r.key)).map((m) => m.company.id);
      covered = coveredBy.length > 0;
    }
    return { key: r.key, requirement: r.label, covered, coveredBy };
  });
}

export function requiredLocalBpsOf(req: TenderRequirements): number {
  return Math.max(REQUIRED_LOCAL_BPS, req.requiredLocalBps ?? REQUIRED_LOCAL_BPS);
}

/** Validación por código de una propuesta (la salida de la IA no es confiable). */
export function validateProposal(
  companyIds: string[],
  bps: number[],
  candidates: Map<string, Candidate>,
  requiredLocalBps: number,
): { ok: true; localShareBps: number } | { ok: false; reason: string } {
  if (companyIds.length < MIN_MEMBERS || companyIds.length > MAX_MEMBERS) {
    return { ok: false, reason: "cantidad de socios fuera de rango" };
  }
  if (bps.length !== companyIds.length) return { ok: false, reason: "bps no alinea con socios" };
  if (new Set(companyIds).size !== companyIds.length) return { ok: false, reason: "socios duplicados" };
  if (!companyIds.every((id) => candidates.has(id))) return { ok: false, reason: "socio fuera de candidatos" };
  if (!bps.every((b) => Number.isInteger(b) && b > 0 && b <= TOTAL_BPS)) {
    return { ok: false, reason: "bps inválido" };
  }
  const sum = bps.reduce((a, b) => a + b, 0);
  if (sum !== TOTAL_BPS) return { ok: false, reason: "Σbps ≠ 10000" };
  const localShareBps = companyIds.reduce(
    (acc, id, i) => acc + (candidates.get(id)!.isLocal ? bps[i] : 0),
    0,
  );
  if (localShareBps < requiredLocalBps) return { ok: false, reason: "cupo local insuficiente" };
  return { ok: true, localShareBps };
}

function byCoverageThenName(a: Candidate, b: Candidate): number {
  return (
    b.covers.size - a.covers.size ||
    a.company.legalName.localeCompare(b.company.legalName) ||
    a.company.id.localeCompare(b.company.id)
  );
}

/**
 * Fallback determinístico: greedy por cobertura priorizando locales.
 * Devuelve null si no hay combinación válida (p. ej. sin locales o < 2 candidatos).
 */
export function greedyProposal(
  candidates: Candidate[],
  reqs: Requirement[],
  requiredLocalBps: number,
): { companyIds: string[]; suggestedBps: number[] } | null {
  if (candidates.length < MIN_MEMBERS) return null;
  const sorted = [...candidates].sort(byCoverageThenName);
  const locals = sorted.filter((c) => c.isLocal);
  if (locals.length === 0 && requiredLocalBps > 0) return null;

  const selected: Candidate[] = [];
  const covered = new Set<string>();
  const add = (c: Candidate) => {
    selected.push(c);
    c.covers.forEach((k) => covered.add(k));
  };
  const weightOf = (c: Candidate) => Math.max(1, c.covers.size);

  // 1) Locales hasta que su peso proporcional alcance el cupo (como mínimo uno).
  for (const l of locals) {
    if (selected.length >= MAX_MEMBERS - 1) break;
    add(l);
    const localW = selected.reduce((a, c) => a + weightOf(c), 0);
    const restW = sorted.filter((c) => !selected.includes(c)).slice(0, 1).reduce((a, c) => a + weightOf(c), 0);
    if ((localW / (localW + restW)) * TOTAL_BPS >= requiredLocalBps) break;
  }

  // 2) Completar requisitos: la que más requisitos nuevos aporta.
  const reqKeys = reqs.map((r) => r.key);
  while (selected.length < MAX_MEMBERS) {
    const missing = reqKeys.filter((k) => !covered.has(k));
    if (missing.length === 0) break;
    let best: Candidate | null = null;
    let bestGain = 0;
    for (const c of sorted) {
      if (selected.includes(c)) continue;
      const gain = missing.filter((k) => c.covers.has(k)).length;
      if (gain > bestGain) {
        best = c;
        bestGain = gain;
      }
    }
    if (!best) break;
    add(best);
  }

  // 3) Mínimo 2 socios.
  for (const c of sorted) {
    if (selected.length >= MIN_MEMBERS) break;
    if (!selected.includes(c)) add(c);
  }
  if (selected.length < MIN_MEMBERS) return null;

  // 4) bps proporcional a la cobertura, múltiplos de 100.
  const weights = selected.map(weightOf);
  const totalW = weights.reduce((a, b) => a + b, 0);
  const bps = weights.map((w) => Math.max(BPS_STEP, Math.floor((TOTAL_BPS * w) / totalW / BPS_STEP) * BPS_STEP));
  // Ajuste del último para sumar 10000 (si se pasa, se descuenta del mayor).
  let diff = TOTAL_BPS - bps.reduce((a, b) => a + b, 0);
  const last = bps.length - 1;
  if (diff >= 0) {
    bps[last] += diff;
  } else {
    while (diff < 0) {
      const i = bps.indexOf(Math.max(...bps));
      bps[i] -= BPS_STEP;
      diff += BPS_STEP;
    }
  }

  // 5) Respetar el cupo local moviendo bps de no locales a locales.
  const isLocal = selected.map((c) => c.isLocal);
  const localSum = () => bps.reduce((a, b, i) => a + (isLocal[i] ? b : 0), 0);
  while (localSum() < requiredLocalBps) {
    let donor = -1;
    for (let i = 0; i < bps.length; i++) {
      if (!isLocal[i] && bps[i] > BPS_STEP && (donor < 0 || bps[i] > bps[donor])) donor = i;
    }
    const receiver = isLocal.indexOf(true);
    if (donor < 0 || receiver < 0) return null;
    const step = Math.min(BPS_STEP, requiredLocalBps - localSum(), bps[donor] - 1);
    bps[donor] -= step;
    bps[receiver] += step;
  }

  return { companyIds: selected.map((c) => c.company.id), suggestedBps: bps };
}

export class MatchingService {
  constructor(
    private readonly deps: {
      companies: CompaniesStore;
      attestations: AttestationsReader;
      tenders: TenderReader;
      ai: Pick<AiService, "proposeConsortia">;
      now?: () => Date;
    },
  ) {}

  /** Filtro duro: VERIFIED + attestation ACTIVE vigente al deadline + cubre ≥ 1 requisito. */
  async candidates(deadline: Date | null, reqs: Requirement[]): Promise<Candidate[]> {
    const now = this.deps.now?.() ?? new Date();
    const mustBeValidAt = deadline && deadline > now ? deadline : now;
    const companies = (await this.deps.companies.list({ verified: true })).items;
    const out: Candidate[] = [];
    for (const company of companies) {
      if (company.status !== "VERIFIED") continue;
      const att = await this.deps.attestations.findActiveByCompany(company.id);
      if (!att || att.expiresAt <= mustBeValidAt) continue;
      const covers = companyCovers(company, reqs);
      if (covers.size === 0) continue;
      out.push({ company, isLocal: att.isLocal, covers });
    }
    return out;
  }

  async propose(tenderId: string): Promise<MatchResponse> {
    const tender = await this.deps.tenders.getRequirements(tenderId);
    if (!tender) throw new AppError("NOT_FOUND", "Licitación no encontrada");

    const reqs = buildRequirements(tender.requirements);
    const requiredLocalBps = requiredLocalBpsOf(tender.requirements);
    const candidates = await this.candidates(tender.deadline, reqs);
    const byId = new Map(candidates.map((c) => [c.company.id, c]));
    const labelOf = new Map(reqs.map((r) => [r.key, r.label]));

    const base = { tenderId, candidatesCount: candidates.length, requiredLocalBps };
    if (candidates.length < MIN_MEMBERS) {
      return { ...base, proposals: [], model: null, promptVersion: null };
    }

    const aiCandidates: MatchCandidate[] = candidates.map((c) => ({
      id: c.company.id,
      legalName: c.company.legalName,
      rubro: c.company.rubro,
      isLocalJujuy: c.isLocal,
      capabilities: c.company.capabilities ?? {},
      covers: [...c.covers].map((k) => labelOf.get(k)!),
    }));

    let aiProposals: MatchProposal[] = [];
    let model: string | null = null;
    let promptVersion: string | null = null;
    try {
      const out = await this.deps.ai.proposeConsortia(tender.requirements, aiCandidates, {
        requirementLabels: reqs.map((r) => r.label),
        requiredLocalBps,
      });
      aiProposals = out.result;
      model = out.model;
      promptVersion = out.promptVersion;
    } catch (err) {
      console.warn("[MatchingService] IA no disponible:", err instanceof Error ? err.name : "unknown");
    }

    const proposals: MatchProposalView[] = [];
    const seenSets = new Set<string>();
    for (const p of aiProposals.slice(0, MAX_MATCH_PROPOSALS)) {
      const v = validateProposal(p.companyIds, p.suggestedBps, byId, requiredLocalBps);
      if (!v.ok) continue;
      const setKey = [...p.companyIds].sort().join(",");
      if (seenSets.has(setKey)) continue;
      seenSets.add(setKey);
      proposals.push(this.view(p.companyIds, p.suggestedBps, p.rationale, byId, reqs, v.localShareBps, "ai"));
    }

    if (proposals.length === 0) {
      const g = greedyProposal(candidates, reqs, requiredLocalBps);
      if (g) {
        const v = validateProposal(g.companyIds, g.suggestedBps, byId, requiredLocalBps);
        if (v.ok) {
          proposals.push(
            this.view(
              g.companyIds,
              g.suggestedBps,
              "Sugerencia automática: se priorizaron empresas locales de Jujuy hasta cubrir el cupo " +
                "y luego las que más requisitos del pliego aportan; los porcentajes son proporcionales " +
                "a la cobertura de cada socio.",
              byId,
              reqs,
              v.localShareBps,
              "fallback",
            ),
          );
        }
      }
    }

    return { ...base, proposals, model, promptVersion };
  }

  private view(
    companyIds: string[],
    bps: number[],
    rationale: string,
    byId: Map<string, Candidate>,
    reqs: Requirement[],
    localShareBps: number,
    source: "ai" | "fallback",
  ): MatchProposalView {
    const members = companyIds.map((id) => byId.get(id)!);
    const checklist = buildChecklist(members, reqs);
    return {
      source,
      companies: members.map((m, i) => ({
        companyId: m.company.id,
        legalName: m.company.legalName,
        rubro: m.company.rubro,
        isLocalJujuy: m.isLocal,
        verified: true,
        shareBps: bps[i],
      })),
      companyIds,
      suggestedBps: bps,
      localShareBps,
      rationale: rationale.trim(),
      checklist,
      // Recalculados por código (no se confía en la lista de la IA).
      coveredRequirements: checklist.filter((c) => c.covered).map((c) => c.requirement),
      missingRequirements: checklist.filter((c) => !c.covered).map((c) => c.requirement),
    };
  }
}
