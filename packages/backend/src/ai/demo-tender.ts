import "server-only";
import type { TenderRequirements } from "./schemas";

// Pliego de demo (respuesta cacheada) para cuando la IA no está disponible.
// Ver docs/specs/backend/arquitectura.md §5.
export const DEMO_TENDER_REQUIREMENTS: TenderRequirements = {
  title:
    "Servicio integral de transporte de salmuera, movimiento de suelos y mantenimiento de caminos - Proyecto Litio Salar de Olaroz",
  miningCompany: "Minera Litio Puna S.A.",
  deadline: "2026-12-15T15:00:00-03:00",
  requiredLocalBps: 3000,
  minFleet: { trucks: 12, machines: 6 },
  requiredCertifications: ["ISO 9001", "ISO 14001", "ISO 45001"],
  requiredExperienceYears: 5,
  requiredServices: [
    "Transporte de salmuera y cargas generales",
    "Movimiento de suelos",
    "Mantenimiento de caminos mineros",
  ],
  bidGuaranteePct: 1,
  estimatedAmountUsd: 2_400_000,
};
