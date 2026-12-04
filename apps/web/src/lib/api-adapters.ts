import type { CompanyPublicProfile } from "@consorcios/shared/api/companies";
import type { TenderDetail, TenderSummary } from "@consorcios/shared/api/tenders";
import type { DemoCompany, DemoTender } from "@consorcios/shared/mocks/sala";
import { getDemoWallets, type DemoWalletRole } from "@/lib/demo-wallets";

/** Perfil real de la API → shape visual que ya usan Sala/Licitaciones. */
export function companyToDemoCompany(c: CompanyPublicProfile): DemoCompany & { authorityWallet?: string | null } {
  const wallets = getDemoWallets();
  const roleId = wallets
    ? (Object.entries(wallets).find(([, w]) => w.publicKey === c.authorityWallet)?.[0] as DemoWalletRole | undefined)
    : undefined;
  return {
    id: c.id,
    roleId: roleId === "pyme1" || roleId === "pyme2" || roleId === "pyme3" ? roleId : undefined,
    legalName: c.legalName,
    city: c.isLocalJujuy ? "Jujuy" : "Fuera de Jujuy",
    rubro: c.rubro,
    isLocal: c.isLocalJujuy,
    verified: c.status === "VERIFIED" && c.attestation?.status === "ACTIVE",
    attestationExpiresAt: c.attestation?.expiresAt ?? "",
    capabilities: {
      fleet: {
        trucks: c.capabilities?.fleet?.trucks ?? 0,
        machines: c.capabilities?.fleet?.machines ?? 0,
      },
      certifications: c.capabilities?.certifications ?? [],
      experienceYears: c.capabilities?.experienceYears ?? 0,
      services: c.capabilities?.services ?? [],
    },
    authorityWallet: c.authorityWallet,
  };
}

export function tenderToDemoTender(t: TenderDetail): DemoTender {
  const r = t.requirements;
  return {
    id: t.id,
    title: r.title || t.title,
    miningCompany: r.miningCompany || t.miningCompany,
    deadline: r.deadline ?? t.deadline ?? new Date(Date.now() + 21 * 86_400_000).toISOString(),
    requiredLocalBps: r.requiredLocalBps ?? t.requiredLocalBps,
    minFleet: r.minFleet,
    requiredCertifications: r.requiredCertifications,
    requiredExperienceYears: r.requiredExperienceYears,
    requiredServices: r.requiredServices,
    bidGuaranteePct: r.bidGuaranteePct ?? 0,
    estimatedAmountUsd: r.estimatedAmountUsd ?? t.estimatedAmountUsd ?? 0,
    sourceUrl: t.sourceUrl,
    createdAt: t.createdAt,
  };
}

export function tenderSummaryLabel(t: TenderSummary): string {
  return `${t.title} · ${t.miningCompany}`;
}

/** Los montos de la API son unidades mínimas USDC (6 decimales) en string. */
export const usdcToMicroString = (usdc: number): string =>
  BigInt(Math.max(0, Math.round(usdc * 1_000_000))).toString();

export const microToUsdc = (micro: string | number | bigint): number => Number(micro) / 1_000_000;
