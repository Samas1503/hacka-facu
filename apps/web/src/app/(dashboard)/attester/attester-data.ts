import type { AttesterQueueResponse } from "@consorcios/shared/api/attester";
import type { GetCompanyResponse } from "@consorcios/shared/api/companies";
import type { DocumentMeta } from "@consorcios/shared/api/documents";
import type { DocType } from "@consorcios/shared/domain";
import { DOC_TYPE_LABEL } from "@consorcios/shared/mocks/attester";

const DAY = 86_400_000;

/** Reexporta el mapa de etiquetas (no es dato mock: es presentación). */
export { DOC_TYPE_LABEL };

/** Días hasta `iso` (YYYY-MM-DD o ISO) desde hoy; negativo = vencido. */
export const daysUntil = (iso: string) => {
  const day = iso.length === 10 ? `${iso}T00:00:00Z` : iso;
  return Math.round((Date.parse(day) - Date.now()) / DAY);
};

/** DD/MM/AA determinista (sin zona horaria) para fechas `YYYY-MM-DD`. */
export const fmtDate = (iso: string) => {
  if (iso.length > 10) {
    return new Date(iso).toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    });
  }
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y.slice(2)}`;
};

export type DocVigency = "ok" | "soon" | "expired";
export const docVigency = (doc: Pick<DocumentMeta, "expiresAt">): DocVigency => {
  const d = daysUntil(doc.expiresAt);
  if (d < 0) return "expired";
  if (d <= 30) return "soon";
  return "ok";
};

export type QueueEntry = {
  id: string;
  legalName: string;
  cuitMasked: string;
  rubro: string;
  isLocalJujuy: boolean;
  missingRequired: DocType[];
  documents: DocumentMeta[];
  documentsPending: number;
  submittedAt: string;
  submittedDaysAgo: number;
};

export function queueItemToEntry(
  item: AttesterQueueResponse["items"][number],
): QueueEntry {
  return {
    id: item.companyId,
    legalName: item.legalName,
    cuitMasked: item.cuitMasked,
    rubro: item.rubro,
    isLocalJujuy: item.isLocalJujuy,
    missingRequired: item.missingRequired,
    documents: item.documents,
    documentsPending: item.documentsPending,
    submittedAt: item.submittedAt,
    submittedDaysAgo: Math.max(
      0,
      Math.round((Date.now() - Date.parse(item.submittedAt)) / DAY),
    ),
  };
}

export type VerifiedEntry = {
  id: string;
  legalName: string;
  cuitMasked: string;
  rubro: string;
  isLocalJujuy: boolean;
  /** VERIFIED si la attestation sigue activa; REVOKED/EXPIRED si quedó en la historia. */
  status: string;
  attestationPda: string | null;
  rootHash: string | null;
  expiresAt: string | null;
};

export function companyDetailToVerifiedEntry(
  c: GetCompanyResponse,
): VerifiedEntry {
  return {
    id: c.id,
    legalName: c.legalName,
    cuitMasked: c.cuitMasked,
    rubro: c.rubro,
    isLocalJujuy: c.isLocalJujuy,
    status:
      c.status === "VERIFIED" && c.attestation?.status === "ACTIVE"
        ? "VERIFIED"
        : (c.attestation?.status ?? c.status),
    attestationPda: c.attestation?.attestationPda ?? null,
    rootHash: c.rootHash ?? null,
    expiresAt: c.attestation?.expiresAt ?? null,
  };
}
