"use client";

import Link from "next/link";
import { ConsortiumDetail as ConsortiumDetailView } from "@/components/consortium/consortium-detail";
import { useRole } from "@/components/layout/role-context";
import { apiFetch } from "@/lib/api-client";
import { getDemoWallets, type DemoWalletRole } from "@/lib/demo-wallets";
import { microToUsdc } from "@/lib/api-adapters";
import { useApiQuery } from "@/lib/use-api-query";
import { GetConsortiumResponse, type ConsortiumDetail } from "@/shared/api/consortia";
import type { ConsortiumMock } from "@/shared/mocks/consorcios";

function roleForWallet(wallet: string): string {
  const wallets = getDemoWallets();
  const hit = wallets && (Object.entries(wallets).find(([, w]) => w.publicKey === wallet)?.[0] as DemoWalletRole | undefined);
  return hit ?? wallet.slice(0, 8);
}

export function toConsortiumMock(d: ConsortiumDetail): ConsortiumMock {
  const rep = d.members.find((m) => m.companyId === d.representativeCompanyId) ?? d.members[0];
  const pda = d.consortiumPda ?? "pendiente-de-creacion";
  return {
    id: d.id,
    name: d.name,
    tender: `Pliego ${d.tenderId}`,
    miningCompany: "Minera según pliego",
    status: d.status,
    pda,
    vault: pda,
    contractHash: d.contractHash ?? "0".repeat(64),
    bidPolicy: d.bidGuaranteePolicy ?? "Sin garantía informada",
    deadline: d.deadlineAt,
    requiredLocalBps: 3000,
    representativeRoleId: rep ? roleForWallet(rep.memberWallet) : "",
    createdAt: d.createdAt,
    members: d.members.map((m) => ({
      roleId: roleForWallet(m.memberWallet),
      name: m.legalName,
      city: m.isLocalJujuy ? "Jujuy" : "Fuera de Jujuy",
      bps: m.shareBps,
      isLocal: m.isLocalJujuy,
      fund: microToUsdc(m.fundAmount),
      state: m.signedAt ? "signed" : "pending",
    })),
    events: d.members
      .filter((m) => m.signedAt)
      .map((m) => ({
        label: `${m.legalName} firmó y depositó`,
        detail: `${microToUsdc(m.deposited).toLocaleString("es-AR")} USDC al Fondo Común`,
        at: m.signedAt!,
        tx: pda,
      })),
  };
}

export function DetailLoader({ id }: { id: string }) {
  const { session } = useRole();
  const q = useApiQuery(`consortium:${id}:${session.authVersion}`, () =>
    apiFetch(`/api/consortia/${id}`, GetConsortiumResponse),
  );
  if (session.status === "signing-in" || q.loading) {
    return <div className="mx-auto max-w-6xl"><div className="glass h-64 animate-pulse rounded-2xl" /></div>;
  }
  if (q.error || !q.data) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <section className="glass flex flex-col items-start gap-3 rounded-2xl p-5 md:p-6">
          <h1 className="text-xl font-medium tracking-tight">No pudimos cargar el consorcio</h1>
          <p className="text-sm text-bad">{q.error?.message ?? "No existe o no tenés acceso"}</p>
          <Link href="/consorcios" className="rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium hover:bg-track">Ver mis consorcios</Link>
        </section>
      </div>
    );
  }
  return <ConsortiumDetailView initial={toConsortiumMock(q.data)} />;
}
