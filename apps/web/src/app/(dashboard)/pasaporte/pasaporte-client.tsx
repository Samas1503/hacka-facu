"use client";

import { useState, type FormEvent } from "react";
import { OnchainLink } from "@/components/brand/onchain-link";
import { StatusBadge } from "@/components/brand/status-badge";
import { Select } from "@/components/ui/select";
import { useRole } from "@/components/layout/role-context";
import { apiErrorMessage, apiFetch } from "@/lib/api-client";
import { useApiQuery } from "@/lib/use-api-query";
import { GetCompanyResponse } from "@consorcios/shared/api/companies";
import { ListDocumentsResponse, UploadDocumentResponse } from "@consorcios/shared/api/documents";

const DOC_LABEL: Record<string, string> = {
  AFIP_LIBRE_DEUDA: "Libre deuda AFIP",
  ART: "Constancia ART",
  REG_290: "Registro Ley 290 (Jujuy)",
  ISO: "Certificación ISO",
  ESTATUTO: "Estatuto",
  SEGURO: "Seguro",
  FLOTA: "Flota",
  OTRO: "Otro",
};

const inputCls = "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm";

export function PasaporteClient() {
  const { session } = useRole();
  const companyId = session.me?.companies[0]?.id ?? null;
  const key = `${companyId}:${session.authVersion}`;

  const company = useApiQuery(`company:${key}`, () =>
    companyId ? apiFetch(`/api/companies/${companyId}`, GetCompanyResponse) : Promise.resolve(null),
  );
  const docs = useApiQuery(`docs:${key}`, () =>
    companyId ? apiFetch(`/api/companies/${companyId}/documents`, ListDocumentsResponse) : Promise.resolve(null),
  );

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!companyId) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    data.set("consent", data.get("consent") ? "true" : "false");
    setBusy(true);
    setMsg(null);
    try {
      await apiFetch(`/api/companies/${companyId}/documents`, UploadDocumentResponse, {
        method: "POST",
        body: data,
      });
      form.reset();
      setMsg({ ok: true, text: "Documento subido. Queda pendiente de revisión del verificador." });
      docs.refetch();
      company.refetch();
    } catch (err) {
      setMsg({ ok: false, text: apiErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  if (session.status !== "ready") {
    return <div className="glass mx-auto max-w-4xl rounded-2xl p-6 text-sm text-muted-foreground">Conectando la wallet…</div>;
  }
  if (!companyId) {
    return (
      <div className="glass mx-auto max-w-4xl rounded-2xl p-6">
        <h1 className="text-xl font-semibold">Mi pasaporte</h1>
        <p className="mt-2 text-sm text-muted-foreground">Esta wallet no tiene una empresa asociada.</p>
      </div>
    );
  }

  const c = company.data;
  const required = c?.isLocalJujuy ? ["AFIP_LIBRE_DEUDA", "ART", "REG_290"] : ["AFIP_LIBRE_DEUDA", "ART"];
  const items = docs.data?.items ?? [];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="glass rounded-2xl p-6">
        {c ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-2xl font-semibold">{c.legalName}</h1>
                <p className="mt-1 text-sm text-muted-foreground">
                  CUIT {c.cuitMasked} · {c.rubro}
                  {c.isLocalJujuy ? " · Local Jujuy" : ""}
                </p>
              </div>
              <StatusBadge status={c.status} />
            </div>
            {c.attestation ? (
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                <StatusBadge status={c.attestation.status} />
                {c.attestation.expiresAt && (
                  <span className="text-muted-foreground">Vigente hasta {c.attestation.expiresAt.slice(0, 10)}</span>
                )}
                {c.attestation.attestationPda && (
                  <OnchainLink value={c.attestation.attestationPda}>Attestation on-chain</OnchainLink>
                )}
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted-foreground">
                Sin attestation todavía. Subí los documentos obligatorios para que el verificador pueda aprobarte.
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{company.error ? apiErrorMessage(company.error) : "Cargando…"}</p>
        )}
      </section>

      <section className="glass rounded-2xl p-6">
        <h2 className="text-lg font-semibold">Documentos</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Obligatorios: {required.map((t) => DOC_LABEL[t]).join(", ")}.
        </p>
        <ul className="mt-4 divide-y divide-white/5">
          {items.length === 0 && <li className="py-3 text-sm text-muted-foreground">Todavía no subiste documentos.</li>}
          {items.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span>
                {DOC_LABEL[d.docType] ?? d.docType}
                <span className="ml-2 text-muted-foreground">vence {d.expiresAt}</span>
              </span>
              <StatusBadge status={d.review} />
            </li>
          ))}
        </ul>

        <form onSubmit={upload} className="mt-6 grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            Tipo
            <Select
              name="docType"
              required
              aria-label="Tipo de documento"
              defaultValue={required.find((t) => !items.some((d) => d.docType === t)) ?? "AFIP_LIBRE_DEUDA"}
              options={Object.entries(DOC_LABEL).map(([value, label]) => ({ value, label }))}
              className="mt-1 flex w-full"
            />
          </label>
          <label className="text-sm">
            PDF (máx. 4 MB)
            <input name="file" type="file" accept="application/pdf" required className={inputCls} />
          </label>
          <label className="text-sm">
            Emitido
            <input name="issuedAt" type="date" required className={inputCls} />
          </label>
          <label className="text-sm">
            Vence
            <input name="expiresAt" type="date" required className={inputCls} />
          </label>
          <label className="flex items-start gap-2 text-sm sm:col-span-2">
            <input name="consent" type="checkbox" required className="mt-1" />
            <span className="text-muted-foreground">
              Presto consentimiento para el tratamiento de estos datos según la Ley 25.326. El archivo se guarda cifrado y solo lo ve el verificador.
            </span>
          </label>
          <div className="flex items-center gap-3 sm:col-span-2">
            <button type="submit" disabled={busy} className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
              {busy ? "Subiendo…" : "Subir documento"}
            </button>
            {msg && <span className={msg.ok ? "text-sm text-ok" : "text-sm text-bad"}>{msg.text}</span>}
          </div>
        </form>
      </section>
    </div>
  );
}
