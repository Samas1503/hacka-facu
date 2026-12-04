import type { MatchProposalView } from "@consorcios/shared/api/matching";

export type MatchScore = {
  /** 0–100, entero. */
  total: number;
  parts: { label: string; points: number; max: number }[];
};

/**
 * Compatibilidad de una propuesta de consorcio con el pliego. La calcula el código (no la IA)
 * para que el número sea estable y explicable:
 *   60 pts · requisitos del pliego cubiertos
 *   20 pts · cupo local: proporcional hasta el doble del mínimo (más margen = menos riesgo)
 *   10 pts · empresas con attestation vigente
 *   10 pts · reparto equilibrado: con responsabilidad solidaria, depender de un socio que
 *            concentra más del 40% suma riesgo (cae lineal hasta 0 en 80%)
 */
export function matchScore(p: MatchProposalView, requiredLocalBps: number): MatchScore {
  const items = p.checklist.length;
  const covered = p.checklist.filter((c) => c.covered).length;
  const req = items === 0 ? 60 : (covered / items) * 60;
  const local = requiredLocalBps <= 0 ? 20 : Math.min(p.localShareBps / (requiredLocalBps * 2), 1) * 20;
  const verified =
    p.companies.length === 0 ? 0 : (p.companies.filter((c) => c.verified).length / p.companies.length) * 10;
  const maxShare = Math.max(0, ...p.suggestedBps);
  const balance = Math.max(0, Math.min(1, (8000 - maxShare) / 4000)) * 10;
  const parts = [
    { label: `Requisitos cubiertos (${covered}/${items})`, points: Math.round(req), max: 60 },
    { label: "Margen sobre el cupo local", points: Math.round(local), max: 20 },
    { label: "Empresas verificadas", points: Math.round(verified), max: 10 },
    { label: "Reparto equilibrado", points: Math.round(balance), max: 10 },
  ];
  return { total: Math.round(req + local + verified + balance), parts };
}
