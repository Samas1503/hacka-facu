// Datos públicos del QR de verificación (issue #25) mientras no hay API:
// GET /api/verify/:pda + lecturas del RPC (vault, attestations).
import { cobrosConsortium } from "./cobros";

export type VerifyMember = {
  legalName: string;
  wallet: string;
  bps: number;
  isLocalJujuy: boolean;
  signedFunded: boolean;
  attestationActive: boolean;
  attestationExpiresAt: string;
  attestationPda: string;
};

export type VerifyMock = {
  consortiumPda: string;
  name: string;
  tender: string;
  status: "AWARDED";
  awardedAt: string;
  requiredLocalBps: number;
  fundRequired: number;
  vaultBalance: number;
  vaultAddress: string;
  contractHash: string;
  contractFile: { href: string; name: string; sizeBytes: number };
  policyNumber: string;
  /** Última reconciliación BD ↔ cadena (se fija al cargar el mock, ~6 min atrás). */
  lastReconciledAt: string;
  mismatches: number;
  members: VerifyMember[];
  txs: { create: string; seal: string; outcome: string; lastDistribution: string };
};

/** SHA-256 real de `public/demo/contrato-ute-olaroz-v1.pdf` (verificado con sha256sum). */
export const VERIFY_CONTRACT_SHA256 =
  "9a4219dc8f5878082e32d1cf83f51e9d26d8ba6905871eabfa8eab6b53959f5e";

const demoVerify: VerifyMock = {
  consortiumPda: cobrosConsortium.pda,
  name: cobrosConsortium.name,
  tender: cobrosConsortium.tender,
  status: "AWARDED",
  awardedAt: "2026-09-14T17:20:00.000Z",
  requiredLocalBps: 3000,
  fundRequired: 20000,
  vaultBalance: 20000,
  vaultAddress: "FundVau1tUTEo1arozJSDpbD5jBkheTqA83TZRuJo",
  contractHash: VERIFY_CONTRACT_SHA256,
  contractFile: {
    href: "/demo/contrato-ute-olaroz-v1.pdf",
    name: "contrato-ute-olaroz-v1.pdf",
    sizeBytes: 3072,
  },
  policyNumber: "POL-OLZ-2026-0114",
  lastReconciledAt: new Date(Date.now() - 6 * 60_000).toISOString(),
  mismatches: 0,
  members: [
    {
      legalName: "Vial Andina SRL",
      wallet: "Via1AndinaSRL1111111111111111111111111111",
      bps: 4500,
      isLocalJujuy: false,
      signedFunded: true,
      attestationActive: true,
      attestationExpiresAt: "2027-01-15",
      attestationPda: "AttestVia111111111111111111111111111111",
    },
    {
      legalName: "Logística Puna SA",
      wallet: "LogPunaSA111111111111111111111111111111111",
      bps: 3500,
      isLocalJujuy: true,
      signedFunded: true,
      attestationActive: true,
      attestationExpiresAt: "2026-12-01",
      attestationPda: "AttestPuna11111111111111111111111111111",
    },
    {
      legalName: "SegurNOA",
      wallet: "SegurNOA1111111111111111111111111111111111",
      bps: 2000,
      isLocalJujuy: false,
      signedFunded: true,
      attestationActive: true,
      attestationExpiresAt: "2027-03-01",
      attestationPda: "AttestSegur1111111111111111111111111111",
    },
  ],
  txs: {
    create:
      "2wRbY6eX1bSzYdK0gT6eH4kL0pP5sU6vW9xY1zA3bC5dG7iK9mO1rT3vW0yC1zE4hJ8lN1qR2s",
    seal: "3xScZ7fY2cTaZeL1hU7fI5lM1qQ6tV7wX0yZ2aB4cD6eH8jL0nP2sU4wX1zD2yF5iK9mO2rT3",
    outcome:
      "4yTdA8gZ3dUbAfM2iV8gJ6mN2rR7uW8xY1zA3bC5dE7fI9kM1oQ3tV5xY2aE3zG6jL0nP3sT4",
    lastDistribution:
      "KbPbo3H3HVfw7b1DduZ95KFhojZTZwdohqhMRRmdXHm3DhyFPVjbjdqhhXHZsHdFRVbMmsKdRMBRsbfbw7TVj3f",
  },
};

/** Mock de GET /api/verify/:pda — solo datos públicos (nada de CUITs completos). */
export function getVerifyMock(pda: string): VerifyMock | null {
  return pda === demoVerify.consortiumPda ? demoVerify : null;
}

/** PDA del consorcio de la demo (para el QR y el estado "no encontrado"). */
export const DEMO_VERIFY_PDA = demoVerify.consortiumPda;
