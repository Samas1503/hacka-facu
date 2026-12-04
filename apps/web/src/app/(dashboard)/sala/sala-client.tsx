/* eslint-disable react-hooks/set-state-in-effect -- bootstrap cliente: estas cargas son externas y dependen de la sesión demo */
"use client";

import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Check,
  FileSignature,
  ShieldCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRole } from "@/components/layout/role-context";
import { apiFetch, apiErrorMessage } from "@/lib/api-client";
import { companyToDemoCompany, tenderToDemoTender, usdcToMicroString } from "@/lib/api-adapters";
import { signSendAndConfirm } from "@/lib/solana-tx";
import { useApiQuery } from "@/lib/use-api-query";
import { ListCompaniesResponse } from "@consorcios/shared/api/companies";
import { PrepareTxResponse } from "@consorcios/shared/api/consortia";
import { ApproveContractResponse, GenerateContractResponse, GetContractResponse } from "@consorcios/shared/api/contracts";
import { ListTendersResponse, TenderDetail as TenderDetailSchema } from "@consorcios/shared/api/tenders";
import { bpsToPct, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  buildContractSections,
  evaluateAlerts,
  evaluateRequirements,
  type ContractInput,
  type DemoCompany,
} from "@consorcios/shared/mocks/sala";
import { CompatibilityPanel } from "./compatibility-panel";
import {
  GEN_STEPS,
  ContractPanel,
  type ContractPhase,
} from "./contract-panel";
import {
  MembersPanel,
  rebalanceShare,
  rescaleTo,
  type ReservePayee,
  type SalaMember,
} from "./members-panel";

type TxPhase =
  | "idle"
  | "confirm"
  | "preparing"
  | "signing"
  | "confirming"
  | "done";

const seedMembers = (directory: DemoCompany[]): SalaMember[] => {
  const preferred = ["pyme1", "pyme2", "pyme3"]
    .map((r) => directory.find((c) => c.roleId === r))
    .filter((c): c is DemoCompany => !!c);
  const chosen = (preferred.length >= 2 ? preferred : directory.filter((c) => c.verified).slice(0, 3)).slice(0, 3);
  return chosen.map((company, i) => ({ company, bps: [4500, 3500, 2000][i] ?? Math.round(10000 / chosen.length) }));
};

const daysBefore = (iso: string, days: number) =>
  new Date(new Date(iso).getTime() - days * 86_400_000)
    .toISOString()
    .slice(0, 16);

const txLabel: Record<Exclude<TxPhase, "idle" | "confirm" | "done">, string> = {
  preparing: "Preparando la transacción…",
  signing: "Firmando con la wallet…",
  confirming: "Confirmando en Devnet…",
};

export function SalaClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const licitacion = searchParams.get("licitacion");
  // Viene del matcheo de socios: /sala?licitacion=…&socios=id1,id2&bps=4500,3500
  const presetIds = searchParams.get("socios")?.split(",").filter(Boolean) ?? [];
  const presetBps = searchParams.get("bps")?.split(",").map(Number) ?? [];
  const { role, session } = useRole();

  const tendersQuery = useApiQuery(`tenders:${session.authVersion}`, () =>
    apiFetch("/api/tenders", ListTendersResponse),
  );
  const tenderId = licitacion || tendersQuery.data?.items[0]?.id || "";
  const tenderQuery = useApiQuery(`tender:${tenderId}:${session.authVersion}`, () =>
    tenderId
      ? apiFetch(`/api/tenders/${tenderId}`, TenderDetailSchema)
      : Promise.reject(new Error("Todavía no hay pliegos cargados")),
  );
  const companiesQuery = useApiQuery(`companies:${session.authVersion}`, () =>
    apiFetch("/api/companies?limit=100", ListCompaniesResponse),
  );
  const tender = tenderQuery.data
    ? tenderToDemoTender(tenderQuery.data)
    : {
        id: "",
        title: "",
        miningCompany: "",
        deadline: new Date().toISOString(),
        requiredLocalBps: 3000,
        minFleet: { trucks: 0, machines: 0 },
        requiredCertifications: [],
        requiredExperienceYears: 0,
        requiredServices: [],
        bidGuaranteePct: 0,
        estimatedAmountUsd: 0,
        sourceUrl: null,
        createdAt: new Date().toISOString(),
      };
  const directory = useMemo(
    () => (companiesQuery.data?.items ?? []).map(companyToDemoCompany),
    [companiesQuery.data],
  );

  const [members, setMembers] = useState<SalaMember[]>([]);
  // null = el usuario no tocó el campo: toma el default del pliego activo
  // (así funciona también cuando el pliego se resuelve después de montar).
  const [fundTotalInput, setFundTotalInput] = useState<number | null>(null);
  const [signDeadlineInput, setSignDeadlineInput] = useState<string | null>(
    null,
  );
  const fundTotal =
    fundTotalInput ??
    Math.round((tender.estimatedAmountUsd * tender.bidGuaranteePct) / 100);
  const signDeadline = signDeadlineInput ?? daysBefore(tender.deadline, 3);
  const [representativeId, setRepresentativeId] = useState("");
  const [policy, setPolicy] = useState("POL-2026-0042");
  const [reserveBps, setReserveBps] = useState(1000);
  const [payees, setPayees] = useState<ReservePayee[]>([
    { label: "Subcontratista", wallet: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM" },
    { label: "Impuestos", wallet: "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1" },
  ]);

  const [phase, setPhase] = useState<ContractPhase>("idle");
  const [genStep, setGenStep] = useState(0);
  const [contractHash, setContractHash] = useState<string | null>(null);
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [signingId, setSigningId] = useState<string | null>(null);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [contractVersion, setContractVersion] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Snapshot de los datos usados al generar: si cambian, el contrato queda "viejo".
  const [snapshot, setSnapshot] = useState<ContractInput | null>(null);

  const [tx, setTx] = useState<TxPhase>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (members.length > 0 || directory.length === 0) return;
    const preset = presetIds
      .map((id, i) => {
        const company = directory.find((c) => c.id === id);
        return company ? { company, bps: presetBps[i] ?? 0 } : null;
      })
      .filter((m): m is SalaMember => m !== null);
    const presetOk = preset.length >= 2 && preset.reduce((a, m) => a + m.bps, 0) === 10000;
    const seeded = presetOk ? preset : seedMembers(directory);
    if (seeded.length > 0) {
      setMembers(seeded);
      setRepresentativeId(seeded[0].company.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- el preset se lee una sola vez al montar
  }, [directory, members.length]);

  const localBps = members
    .filter((m) => m.company.isLocal)
    .reduce((a, m) => a + m.bps, 0);
  const totalBps = members.reduce((a, m) => a + m.bps, 0);

  const checks = useMemo(
    () => evaluateRequirements(members, tender),
    [members, tender],
  );
  const alerts = useMemo(
    () => evaluateAlerts(members, tender),
    [members, tender],
  );
  const attestationsOk = members.every(
    (m) =>
      m.company.verified &&
      new Date(m.company.attestationExpiresAt).getTime() >
        new Date(tender.deadline).getTime(),
  );

  const contractInput: ContractInput = useMemo(
    () => ({
      consortiumName: consortiumNameFromTender(tender),
      tender,
      members: members.map((m) => ({
        company: m.company,
        bps: m.bps,
        fund: Math.round((fundTotal * m.bps) / 10000),
      })),
      representativeId,
      signDeadline: signDeadline
        ? new Date(signDeadline).toISOString()
        : tender.deadline,
      bidGuaranteePolicy: policy,
      reserveBps,
      fundTotal,
    }),
    [tender, members, fundTotal, representativeId, signDeadline, policy, reserveBps],
  );

  const sections = useMemo(
    () => (phase === "generated" && snapshot ? buildContractSections(snapshot) : []),
    [phase, snapshot],
  );
  const dirty =
    phase === "generated" &&
    snapshot !== null &&
    JSON.stringify(snapshot) !== JSON.stringify(contractInput);

  const approvedAll =
    phase === "generated" &&
    approvedIds.length === members.length &&
    members.length >= 2 &&
    !dirty;

  function setShare(index: number, bps: number) {
    setMembers((ms) => rebalanceShare(ms, index, bps));
  }

  function setFund(index: number, amount: number) {
    if (fundTotal <= 0) return;
    setShare(index, Math.round((Math.max(0, amount) / fundTotal) * 10000));
  }

  function addMember(company: DemoCompany) {
    setMembers((ms) => {
      const fair = Math.round(10000 / (ms.length + 1) / 100) * 100;
      return [
        ...rescaleTo(ms, 10000 - fair),
        { company, bps: fair },
      ];
    });
  }

  function removeMember(index: number) {
    setMembers((ms) => rescaleTo(ms.filter((_, i) => i !== index), 10000));
  }

  async function syncDraft(): Promise<string> {
    if (!tender) throw new Error("No hay pliego seleccionado");
    const deadlineIso = new Date(signDeadline).toISOString();
    const body = {
      name: consortiumNameFromTender(tender),
      tenderId: tender.id,
      members: members.map((m) => ({
        companyId: m.company.id,
        shareBps: m.bps,
        fundAmount: usdcToMicroString(Math.round((fundTotal * m.bps) / 10000)),
      })),
      representativeCompanyId: representativeId,
      deadlineAt: deadlineIso,
      bidGuaranteePolicy: policy,
      reserveBps,
      expensePayees: payees.filter((p) => p.label.trim() && p.wallet.trim()),
    };
    if (draftId) {
      await apiFetch(`/api/consortia/${draftId}`, undefined, { method: "PATCH", body });
      return draftId;
    }
    const res = await apiFetch("/api/consortia", undefined, { method: "POST", body }) as { id: string };
    setDraftId(res.id);
    return res.id;
  }

  async function generate() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setError(null);
    setPhase("generating");
    setGenStep(0);
    setApprovedIds([]);
    setContractHash(null);
    GEN_STEPS.forEach((_, i) =>
      timers.current.push(setTimeout(() => setGenStep(i), 800 * i)),
    );
    try {
      const id = await syncDraft();
      const version = await apiFetch(`/api/consortia/${id}/contract/generate`, GenerateContractResponse, {
        method: "POST",
        body: {},
      });
      await apiFetch(`/api/consortia/${id}/contract`, GetContractResponse);
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setPhase("generated");
      setSnapshot(contractInput);
      setContractHash(version.sha256);
      setContractVersion(version.version);
      setApprovedIds([]);
    } catch (err) {
      timers.current.forEach(clearTimeout);
      timers.current = [];
      setPhase("idle");
      setError(apiErrorMessage(err));
    }
  }

  async function approve(company: DemoCompany) {
    if (!draftId || !contractVersion) return;
    setError(null);
    setSigningId(company.id);
    try {
      const res = await apiFetch(`/api/consortia/${draftId}/contract/approve`, ApproveContractResponse, {
        method: "POST",
        body: { version: contractVersion },
      });
      setApprovedIds(res.approvals.map((a) => a.companyId));
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSigningId(null);
    }
  }

  async function createConsortium() {
    if (!draftId) return;
    setError(null);
    setTx("preparing");
    try {
      const prepared = await apiFetch(`/api/consortia/${draftId}/tx/create`, PrepareTxResponse, {
        method: "POST",
        body: {},
      });
      setTx("signing");
      await signSendAndConfirm(prepared, role.id);
      setTx("done");
      router.push(`/consorcios/${draftId}?creado=1`);
    } catch (err) {
      setError(apiErrorMessage(err));
      setTx("idle");
    }
  }

  if (session.status === "signing-in" || tendersQuery.loading || companiesQuery.loading || !tender) {
    return <div className="mx-auto max-w-[1500px]"><div className="glass h-96 animate-pulse rounded-xs" /></div>;
  }
  const firstError = tendersQuery.error ?? tenderQuery.error ?? companiesQuery.error;
  if (firstError) {
    return <div className="mx-auto max-w-3xl py-16 text-center text-sm text-bad">{firstError.message}</div>;
  }

  const preconditions: { ok: boolean; label: string }[] = [
    {
      ok: totalBps === 10000,
      label: `Las participaciones suman 100% (ahora ${bpsToPct(totalBps)})`,
    },
    {
      ok: localBps >= tender.requiredLocalBps,
      label: `El cupo local llega al ${bpsToPct(tender.requiredLocalBps)} exigido por el Decreto 290/24`,
    },
    {
      ok: attestationsOk,
      label: "Todas las attestations vigentes hasta el deadline del pliego",
    },
    {
      ok: approvedAll,
      label:
        phase === "idle" || phase === "generating"
          ? "Generar el contrato y aprobarlo entre todos los socios"
          : dirty
            ? "Regenerar el contrato con los datos actuales"
            : `Contrato aprobado por todos los socios (${approvedIds.length}/${members.length})`,
    },
  ];
  const canCreate = preconditions.every((p) => p.ok);
  const missing = preconditions.filter((p) => !p.ok);

  return (
    <div className="mx-auto flex max-w-[1500px] flex-col gap-4">
      <section
        className="glass reveal flex flex-col gap-3 rounded-xs p-5 md:p-6"
        style={{ "--i": 0 } as React.CSSProperties}
      >
        <Link
          href={`/licitaciones/${tender.id}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Volver al pliego
        </Link>
        <div className="flex flex-col gap-2 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="text-[32px] leading-[1.05] font-medium tracking-[-0.03em]">Sala de Armado</h1>
            <p className="text-sm text-muted-foreground">
              {consortiumNameFromTender(tender)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-1 text-sm lg:items-end">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Building2 className="size-4" aria-hidden />
              {tender.miningCompany}
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <CalendarClock className="size-4" aria-hidden />
              Oferta hasta el{" "}
              {new Date(tender.deadline).toLocaleDateString("es-AR", {
                day: "numeric",
                month: "short",
              })}
            </span>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-3">
        <MembersPanel
          members={members}
          onSetShare={setShare}
          onSetFund={setFund}
          onAdd={addMember}
          onRemove={removeMember}
          directory={directory}
          representativeId={representativeId}
          onSetRepresentative={setRepresentativeId}
          fundTotal={fundTotal}
          onSetFundTotal={setFundTotalInput}
          signDeadline={signDeadline}
          onSetSignDeadline={setSignDeadlineInput}
          policy={policy}
          onSetPolicy={setPolicy}
          reserveBps={reserveBps}
          onSetReserve={setReserveBps}
          payees={payees}
          onSetPayees={setPayees}
        />
        <CompatibilityPanel
          localBps={localBps}
          tender={tender}
          checks={checks}
          alerts={alerts}
          localMemberNames={members
            .filter((m) => m.company.isLocal)
            .map((m) => m.company.legalName)}
        />
        <ContractPanel
          phase={phase}
          genStep={genStep}
          sections={sections}
          contractHash={contractHash}
          members={members}
          approvedIds={approvedIds}
          signingId={signingId}
          dirty={dirty}
          onGenerate={generate}
          onApprove={approve}
        />
      </div>

      <section
        className="glass reveal flex flex-col gap-4 rounded-xs p-5 md:p-6"
        style={{ "--i": 3 } as React.CSSProperties}
      >
        {error && <p role="alert" className="rounded-xs bg-bad/10 px-4 py-3 text-sm text-bad">{error}</p>}
        {tx === "idle" && (
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <ul className="flex flex-col gap-1.5 sm:grid sm:grid-cols-2 sm:gap-x-6">
              {preconditions.map((p) => (
                <li
                  key={p.label}
                  className="flex items-center gap-2 text-xs text-muted-foreground"
                >
                  <span
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded-full",
                      p.ok ? "bg-ok/15 text-ok" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {p.ok ? (
                      <Check className="size-2.5" aria-hidden />
                    ) : (
                      <X className="size-2.5" aria-hidden />
                    )}
                  </span>
                  {p.label}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setTx("confirm")}
              disabled={!canCreate}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-action px-5 py-3 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95 disabled:pointer-events-none disabled:opacity-40"
            >
              <FileSignature className="size-4" aria-hidden />
              Crear consorcio en Solana
            </button>
          </div>
        )}

        {tx === "idle" && !canCreate && (
          <p className="text-xs text-muted-foreground">
            Falta: {missing.map((m) => m.label.toLowerCase()).join(" · ")}
          </p>
        )}

        {tx === "confirm" && (
          <div className="flex flex-col gap-4 rounded-xs bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-2 text-sm font-medium">
                <ShieldCheck className="size-4 text-gold" aria-hidden />
                Confirmar creación del consorcio
              </p>
              <p className="text-xs text-muted-foreground">
                Red: <span className="font-medium text-foreground">Solana Devnet</span> ·
                Fondo común comprometido:{" "}
                <span className="font-medium text-foreground">
                  {formatUsdc(fundTotal)}
                </span>{" "}
                · Crea la cuenta del consorcio y ancla el hash del contrato.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTx("idle")}
                className="rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={createConsortium}
                className="inline-flex items-center gap-2 rounded-lg bg-action px-4 py-2.5 text-sm font-medium text-primary-foreground transition-[filter] hover:brightness-110 active:brightness-95"
              >
                <FileSignature className="size-4" aria-hidden />
                Confirmar y crear
              </button>
            </div>
          </div>
        )}

        {(tx === "preparing" || tx === "signing" || tx === "confirming") && (
          <div
            className="flex items-center gap-3 rounded-xs bg-background/60 px-4 py-3"
            role="status"
          >
            <span
              className="size-4 animate-spin rounded-full border-2 border-gold border-t-transparent"
              aria-hidden
            />
            <p key={tx} className="text-sm text-muted-foreground motion-safe:animate-[fadein_300ms_ease-out]">
              {txLabel[tx]}
            </p>
          </div>
        )}

        {tx === "done" && (
          <p className="flex items-center gap-2 rounded-xs bg-ok/10 px-4 py-3 text-sm text-ok">
            <Check className="size-4" aria-hidden />
            Consorcio creado en Devnet. Llevándote al detalle…
          </p>
        )}
      </section>
    </div>
  );
}

function consortiumNameFromTender(t: {
  title: string;
  miningCompany: string;
}): string {
  const place = t.title.split("—")[1]?.trim();
  if (place) return `UTE ${place}`;
  const first = t.title.split(/[,—]/)[0].trim().split(" ").slice(0, 4).join(" ");
  return `UTE ${first}`;
}
