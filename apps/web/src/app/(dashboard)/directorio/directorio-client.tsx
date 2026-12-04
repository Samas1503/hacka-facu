"use client";

import { useState } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatusBadge } from "@/components/brand/status-badge";
import { useRole } from "@/components/layout/role-context";
import { apiErrorMessage, apiFetch } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { ListCompaniesResponse } from "@consorcios/shared/api/companies";

const inputCls = "rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm";

export function DirectorioClient() {
  const { session } = useRole();
  const [q, setQ] = useState("");
  const [verified, setVerified] = useState(false);
  const [local, setLocal] = useState(false);

  const params = new URLSearchParams({ limit: "100" });
  if (q.trim()) params.set("q", q.trim());
  if (verified) params.set("verified", "true");
  if (local) params.set("local", "true");
  const qs = params.toString();

  const list = useApiQuery(`companies:${qs}:${session.authVersion}`, () =>
    apiFetch(`/api/companies?${qs}`, ListCompaniesResponse),
  );
  const items = list.data?.items ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <section className="glass rounded-2xl p-6">
        <h1 className="text-2xl font-semibold">Directorio de PyMEs</h1>
        <p className="mt-1 text-sm text-muted-foreground">Empresas registradas y su estado de verificación on-chain.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre…" className={`${inputCls} min-w-60 flex-1`} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> Solo verificadas
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={local} onChange={(e) => setLocal(e.target.checked)} /> Solo Jujuy
          </label>
        </div>
      </section>

      {list.error && <p className="text-sm text-bad">{apiErrorMessage(list.error)}</p>}
      {list.loading && !list.data && <div className="glass h-40 animate-pulse rounded-2xl" />}
      {list.data && items.length === 0 && <p className="text-sm text-muted-foreground">No hay empresas con esos filtros.</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <article key={c.id} className="glass rounded-2xl p-5">
            <div className="flex items-start justify-between gap-2">
              <h2 className="font-semibold">{c.legalName}</h2>
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              CUIT {c.cuitMasked} · {c.rubro}
              {c.isLocalJujuy ? " · Jujuy" : ""}
            </p>
            {c.attestation?.attestationPda && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <StatusBadge status={c.attestation.status} />
                <OnchainLink value={c.attestation.attestationPda}>Ver en Solana</OnchainLink>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
