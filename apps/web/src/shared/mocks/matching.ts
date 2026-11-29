// Respaldo del matcheo cuando la API no responde (POST /api/tenders/:id/matches).
// Devuelve la MISMA forma que la API (MatchProposalView) para que la UI no distinga.
import type { MatchProposalView } from "@/shared/api/matching";
import { evaluateRequirements, type DemoCompany, type DemoTender } from "./sala";

const SHARES: Record<number, number[]> = { 2: [6000, 4000], 3: [4500, 3500, 2000] };

function combos<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  return items.flatMap((x, i) => combos(items.slice(i + 1), k - 1).map((rest) => [x, ...rest]));
}

/** Arma hasta 3 equipos: filtra verificadas, prueba combinaciones de 2 y 3 y se queda con las que más cubren. */
export function buildFallbackMatches(directory: DemoCompany[], tender: DemoTender): MatchProposalView[] {
  const candidates = directory.filter((c) => c.verified).slice(0, 10);
  const proposals = [...combos(candidates, 3), ...combos(candidates, 2)]
    .map((team) => {
      // ordenar: las locales primero recibe más % para asegurar el cupo
      const ordered = [...team].sort((a, b) => Number(b.isLocal) - Number(a.isLocal));
      const bps = SHARES[ordered.length];
      const checks = evaluateRequirements(ordered.map((company) => ({ company })), tender);
      const localShareBps = ordered.reduce((a, c, i) => a + (c.isLocal ? bps[i] : 0), 0);
      const covered = checks.filter((c) => c.ok);
      return { ordered, bps, checks, localShareBps, coverage: covered.length / Math.max(checks.length, 1) };
    })
    .filter((p) => p.localShareBps >= tender.requiredLocalBps)
    .sort((a, b) => b.coverage - a.coverage || b.localShareBps - a.localShareBps);

  const seen = new Set<string>();
  const top: typeof proposals = [];
  for (const p of proposals) {
    const key = p.ordered.map((c) => c.id).sort().join(",");
    if (!seen.has(key)) {
      seen.add(key);
      top.push(p);
    }
    if (top.length === 3) break;
  }

  return top.map((p) => ({
    source: "fallback" as const,
    companies: p.ordered.map((c, i) => ({
      companyId: c.id,
      legalName: c.legalName,
      rubro: c.rubro,
      isLocalJujuy: c.isLocal,
      verified: c.verified,
      shareBps: p.bps[i],
    })),
    companyIds: p.ordered.map((c) => c.id),
    suggestedBps: p.bps,
    localShareBps: p.localShareBps,
    rationale: p.ordered
      .map((c) => `${c.legalName} aporta ${c.capabilities.services.slice(0, 2).join(" y ") || c.rubro}${c.isLocal ? " y suma cupo local" : ""}`)
      .join("; ") + ".",
    checklist: p.checks.map((c) => ({ key: c.id, requirement: `${c.label}: ${c.detail}`, covered: c.ok, coveredBy: [] })),
    coveredRequirements: p.checks.filter((c) => c.ok).map((c) => c.label),
    missingRequirements: p.checks.filter((c) => !c.ok).map((c) => c.label),
  }));
}
