import type { ContractFill } from "@/server/ai/schemas";
import type { ContractData } from "@/server/contract/contract-template";

export function contractData(overrides: Partial<ContractData> = {}): ContractData {
  return {
    consortiumName: "UTE Puna Logística",
    tenderTitle: "Transporte de salmuera - Salar de Olaroz",
    miningCompany: "Minera Litio Puna S.A.",
    members: [
      {
        legalName: "Transportes Quebrada S.R.L.",
        cuitMasked: "30-7******-1",
        isLocalJujuy: true,
        shareBps: 4000,
        fundAmountUsdc: "12000.50",
      },
      {
        legalName: "Movimientos del Norte S.A.",
        cuitMasked: "30-6******-2",
        isLocalJujuy: false,
        shareBps: 6000,
        fundAmountUsdc: "18000",
      },
    ],
    representativeName: "Transportes Quebrada S.R.L.",
    deadlineIso: "2026-12-15T18:00:00.000Z",
    bidGuaranteePolicy: null,
    ...overrides,
  };
}

export function contractFill(overrides: Partial<ContractFill> = {}): ContractFill {
  return {
    objeto: "Prestar el servicio de transporte de salmuera y mantenimiento de caminos.",
    plazoMeses: 18,
    domicilioEspecial: "Av. Senador Pérez 100, San Salvador de Jujuy",
    resumenObligaciones: [
      { companyName: "Transportes Quebrada S.R.L.", obligaciones: ["Aportar 8 camiones cisterna"] },
      { companyName: "Movimientos del Norte S.A.", obligaciones: ["Aportar 4 motoniveladoras"] },
    ],
    ...overrides,
  };
}
