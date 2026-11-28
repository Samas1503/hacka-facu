// Datos públicos del QR de verificación (issue #25) mientras no hay API:
// GET /api/verify/:pda + lecturas del RPC (vault, attestations).
import type { ConsortiumStatus } from "@/shared/domain";
import { cobrosConsortium } from "./cobros";
import {
  MY_CONSORTIA,
  fakeTx,
  fundDeposited,
  fundRequired,
  type ConsortiumMock,
} from "./consorcios";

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
  status: ConsortiumStatus;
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
  txs: {
    create: string;
    seal?: string;
    /** set_outcome (adjudicado o no adjudicado). */
    outcome?: string;
    refund?: string;
    lastDistribution?: string;
  };
};

/** SHA-256 real de `public/demo/contrato-ute-olaroz-v1.pdf` (verificado con sha256sum). */
export const VERIFY_CONTRACT_SHA256 =
  "9a4219dc8f5878082e32d1cf83f51e9d26d8ba6905871eabfa8eab6b53959f5e";

// Attestation y wallet por empresa (rol demo): estables entre consorcios, como on-chain.
const COMPANY_PUBLIC: Record<
  string,
  { wallet: string; attestationPda: string; attestationExpiresAt: string }
> = {
  pyme1: {
    wallet: "Via1AndinaSRL1111111111111111111111111111",
    attestationPda: "AttestVia111111111111111111111111111111",
    attestationExpiresAt: "2027-01-15",
  },
  pyme2: {
    wallet: "LogPunaSA111111111111111111111111111111111",
    attestationPda: "AttestPuna11111111111111111111111111111",
    attestationExpiresAt: "2026-12-01",
  },
  pyme3: {
    wallet: "SegurNOA1111111111111111111111111111111111",
    attestationPda: "AttestSegur1111111111111111111111111111",
    attestationExpiresAt: "2027-03-01",
  },
};

const LAST_RECONCILED = new Date(Date.now() - 6 * 60_000).toISOString();

const findEvent = (c: ConsortiumMock, label: string) =>
  c.events.find((e) => e.label.startsWith(label));

const txOf = (c: ConsortiumMock, label: string) => findEvent(c, label)?.tx;

/** Tamaño real de cada public/demo/contrato-<id>-v1.pdf. */
const CONTRACT_SIZES: Record<string, number> = {
  demo: 1737,
  combustible: 1741,
  campamento: 1742,
  olaroz: 1733,
  pozuelos: 1735,
  agua: 1728,
};

/** VerifyMock derivado de un consorcio de shared/mocks/consorcios.ts. */
function verifyFromConsortium(c: ConsortiumMock): VerifyMock {
  return {
    consortiumPda: c.pda,
    name: c.name,
    tender: c.tender,
    status: c.status,
    awardedAt:
      findEvent(c, "Adjudicado")?.at ?? c.closedAt ?? c.sealedAt ?? c.deadline,
    requiredLocalBps: c.requiredLocalBps,
    fundRequired: fundRequired(c),
    // REFUNDED: el vault ya devolvió los depósitos (saldo 0).
    vaultBalance: c.status === "REFUNDED" ? 0 : fundDeposited(c),
    vaultAddress: c.vault,
    contractHash: c.contractHash,
    contractFile: {
      href: `/demo/contrato-${c.id}-v1.pdf`,
      name: `contrato-${c.id}-v1.pdf`,
      sizeBytes: CONTRACT_SIZES[c.id] ?? 1735,
    },
    policyNumber: c.bidPolicy.replace(/^Póliza\s*/, ""),
    lastReconciledAt: LAST_RECONCILED,
    mismatches: 0,
    members: c.members.map((m) => {
      const pub = COMPANY_PUBLIC[m.roleId] ?? {
        wallet: fakeTx(`wallet-${m.roleId}`),
        attestationPda: fakeTx(`attest-${m.roleId}`),
        attestationExpiresAt: "2027-06-30",
      };
      return {
        legalName: m.name,
        wallet: pub.wallet,
        bps: m.bps,
        isLocalJujuy: m.isLocal,
        signedFunded: m.state === "signed",
        attestationActive: true,
        attestationExpiresAt: pub.attestationExpiresAt,
        attestationPda: pub.attestationPda,
      };
    }),
    txs: {
      create: txOf(c, "Consorcio creado") ?? fakeTx(`create-${c.id}`),
      seal: txOf(c, "Consorcio sellado"),
      outcome: txOf(c, "Adjudicado") ?? txOf(c, "No adjudicado"),
      refund: txOf(c, "Reembolso"),
      lastDistribution: txOf(c, "Pago distribuido"),
    },
  };
}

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
  lastReconciledAt: LAST_RECONCILED,
  mismatches: 0,
  members: cobrosConsortium.members.map((m) => {
    const pub = COMPANY_PUBLIC[m.roleId];
    return {
      legalName: m.name,
      wallet: pub.wallet,
      bps: m.bps,
      isLocalJujuy: m.isLocal,
      signedFunded: true,
      attestationActive: true,
      attestationExpiresAt: pub.attestationExpiresAt,
      attestationPda: pub.attestationPda,
    };
  }),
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

const consortiumMocks = new Map(
  MY_CONSORTIA.map((c) => [c.pda, verifyFromConsortium(c)] as const),
);

/** Mock de GET /api/verify/:pda — solo datos públicos (nada de CUITs completos). */
export function getVerifyMock(pda: string): VerifyMock | null {
  if (pda === demoVerify.consortiumPda) return demoVerify;
  return consortiumMocks.get(pda) ?? null;
}

/** PDA del consorcio de la demo (para el QR y el estado "no encontrado"). */
export const DEMO_VERIFY_PDA = demoVerify.consortiumPda;
