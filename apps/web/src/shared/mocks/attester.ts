// Datos sintéticos del panel del attester mientras la API no esté lista
// (GET /api/attester/queue, docs/specs/backend/arquitectura.md §4).
import { maskCuit } from "@/shared/cuit";
import type { DocType } from "@/shared/domain";

/**
 * "Hoy" fijo de la demo: toda la vigencia se calcula contra esta fecha
 * para que el pre-render del servidor y el cliente dibujen lo mismo.
 */
export const MOCK_TODAY = Date.parse("2026-11-28T00:00:00Z");
const DAY = 86_400_000;

export const DOC_TYPE_LABEL: Record<DocType, string> = {
  AFIP_LIBRE_DEUDA: "Libre deuda ARCA",
  ART: "Póliza ART",
  REG_290: "Reg. Prov. Locales (Dec. 290/24)",
  ISO: "Certificado ISO 9001",
  ESTATUTO: "Estatuto social",
  SEGURO: "Seguro de caución",
  FLOTA: "Nómina de flota",
  OTRO: "Otro",
};

export type DocMock = {
  id: string;
  docType: DocType;
  issuedAt: string; // YYYY-MM-DD
  expiresAt: string; // YYYY-MM-DD
  sizeKb: number;
  sha256: string;
};

export type PendingCompany = {
  id: string;
  legalName: string;
  /** Completo solo para el attester (checklist); la UI siempre muestra `cuitMasked`. */
  cuit: string;
  cuitMasked: string;
  rubro: string;
  isLocalJujuy: boolean;
  submittedDaysAgo: number;
  documents: DocMock[];
};

export type VerifiedCompany = {
  id: string;
  legalName: string;
  cuitMasked: string;
  rubro: string;
  isLocalJujuy: boolean;
  status: "VERIFIED" | "REVOKED";
  attestationPda: string;
  rootHash: string;
  expiresAt: string; // YYYY-MM-DD
  verifiedDaysAgo: number;
};

export type ReconItem = {
  check: string;
  entity: string;
  severity: "critical" | "high" | "medium";
  db: string;
  chain: string;
  action: "none" | "autofix" | "backfill";
  hint: string;
};

export type ReconRun = {
  id: string;
  when: string;
  checked: number;
  items: ReconItem[];
};

/** Días hasta `iso` (YYYY-MM-DD) desde MOCK_TODAY; negativo = vencido. */
export const daysUntil = (iso: string) =>
  Math.round((Date.parse(`${iso}T00:00:00Z`) - MOCK_TODAY) / DAY);

/** DD/MM/AA determinista (sin zona horaria). */
export const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};

export type DocVigency = "ok" | "soon" | "expired";
export const docVigency = (doc: DocMock): DocVigency => {
  const d = daysUntil(doc.expiresAt);
  if (d < 0) return "expired";
  if (d <= 30) return "soon";
  return "ok";
};

const sha = (s: string) => s.padEnd(64, "0").slice(0, 64);

const doc = (
  id: string,
  docType: DocType,
  issuedAt: string,
  expiresAt: string,
  sizeKb: number,
  seed: string,
): DocMock => ({ id, docType, issuedAt, expiresAt, sizeKb, sha256: sha(seed) });

// Cola de revisión, de la más antigua a la más nueva.
export const pendingCompanies: PendingCompany[] = [
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f01",
    legalName: "Logística Altos Andinos SA",
    cuit: "30715896342",
    cuitMasked: maskCuit("30715896342"),
    rubro: "Transporte de cargas",
    isLocalJujuy: true,
    submittedDaysAgo: 6,
    documents: [
      doc("d01", "AFIP_LIBRE_DEUDA", "2026-11-02", "2027-02-02", 184, "afip01aa"),
      doc("d02", "ART", "2026-07-01", "2026-12-24", 312, "art002bb"),
      doc("d03", "REG_290", "2026-03-15", "2027-03-15", 96, "reg290cc"),
      doc("d04", "ESTATUTO", "2019-06-20", "2039-06-20", 640, "est04dd"),
      doc("d05", "ISO", "2025-09-10", "2028-09-10", 220, "iso05ee"),
    ],
  },
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f02",
    legalName: "Constructora Altos del Rey SA",
    cuit: "30546872153",
    cuitMasked: maskCuit("30546872153"),
    rubro: "Obras viales",
    isLocalJujuy: false,
    submittedDaysAgo: 4,
    documents: [
      doc("d06", "AFIP_LIBRE_DEUDA", "2026-11-10", "2027-02-10", 176, "afip06ff"),
      doc("d07", "ART", "2025-11-19", "2026-11-19", 305, "art007gg"), // venció hace 9 días
      doc("d08", "ESTATUTO", "2016-04-05", "2036-04-05", 720, "est08hh"),
      doc("d09", "SEGURO", "2026-10-01", "2027-10-01", 150, "seg09ii"),
    ],
  },
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f03",
    legalName: "Seguridad Integral Puna SRL",
    cuit: "33712984568",
    cuitMasked: maskCuit("33712984568"),
    rubro: "Seguridad industrial",
    isLocalJujuy: true,
    submittedDaysAgo: 2,
    documents: [
      doc("d10", "AFIP_LIBRE_DEUDA", "2026-11-15", "2027-02-15", 168, "afip10jj"),
      doc("d11", "ART", "2026-06-01", "2027-06-01", 298, "art011kk"),
      doc("d12", "ESTATUTO", "2021-02-11", "2041-02-11", 512, "est12ll"),
      // Falta REG_290: es local y el checklist lo exige.
    ],
  },
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f04",
    legalName: "Ingeniería del Salar SAS",
    cuit: "30698452176",
    cuitMasked: maskCuit("30698452176"),
    rubro: "Servicios de ingeniería",
    isLocalJujuy: false,
    submittedDaysAgo: 1,
    documents: [
      doc("d13", "AFIP_LIBRE_DEUDA", "2026-09-12", "2026-12-10", 181, "afip13mm"), // vence en 12 días
      doc("d14", "ART", "2026-05-20", "2027-05-20", 289, "art014nn"),
      doc("d15", "ISO", "2024-11-03", "2027-11-03", 205, "iso15oo"),
    ],
  },
];

export const verifiedCompanies: VerifiedCompany[] = [
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f05",
    legalName: "Vial Andina SRL",
    cuitMasked: maskCuit("30612345682"),
    rubro: "Mantenimiento vial",
    isLocalJujuy: false,
    status: "VERIFIED",
    attestationPda: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
    rootHash: sha("root0aa1"),
    expiresAt: "2027-05-14",
    verifiedDaysAgo: 32,
  },
  {
    id: "c0a8a1e2-4f3d-4b8e-9a01-2b3c4d5e6f06",
    legalName: "Logística Puna SA",
    cuitMasked: maskCuit("30705432194"),
    rubro: "Transporte de personal",
    isLocalJujuy: true,
    status: "VERIFIED",
    attestationPda: "8qbHbw2B8THPaJcTyMQYViPnpPQtFQTmKbTDVBQNVKfJ",
    rootHash: sha("root0bb2"),
    expiresAt: "2026-12-22", // vence en 24 días
    verifiedDaysAgo: 87,
  },
];

// Attestation que "emite" la aprobación simulada.
export const NEW_ATTESTATION = {
  pda: "5DfKiL8vpJ4xqPnBzR2eTqHwCsM3yGaUNVbYkWd6mJRt",
  rootHash: sha("root0new"),
  tx: "4hXTCkR1TLTE8vvWKcJeqhfbNPvSMPWrXDN2rFBXKVfPsL6tKQYqAXoCZHL2MnEBdrQAz8F5kMdGZHpVPnYUqBbC",
} as const;

// Últimas corridas del checkeo BD ↔ cadena (checkeo-datos.md §7).
export const reconRuns: ReconRun[] = [
  {
    id: "r01",
    when: "hoy 06:12",
    checked: 14,
    items: [
      {
        check: "company.root_hash",
        entity: "Vial Andina SRL",
        severity: "critical",
        db: "9f2e1ac4",
        chain: "b731d0e8",
        action: "none",
        hint: "Un documento cambió después de atestar. La cadena es la fuente de verdad: revisar la attestation antes de dejarla operar.",
      },
      {
        check: "consortium.status",
        entity: "UTE Transporte de Personal Olaroz",
        severity: "medium",
        db: "OPEN",
        chain: "SEALED",
        action: "autofix",
        hint: "La cadena estaba más adelante; se corrigió la fila en la BD.",
      },
    ],
  },
  {
    id: "r02",
    when: "ayer 06:12",
    checked: 14,
    items: [],
  },
];
