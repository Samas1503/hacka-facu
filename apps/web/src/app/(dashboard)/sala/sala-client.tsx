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
  useSyncExternalStore,
} from "react";
import { sha256 } from "@/shared/hashing";
import { bpsToPct, formatUsdc } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  buildContractSections,
  buildContractText,
  DEFAULT_TENDER,
  demoDirectory,
  evaluateAlerts,
  evaluateRequirements,
  findTender,
  serverTenders,
  storedTenders,
  subscribeStoredTenders,
  type ContractInput,
  type DemoCompany,
} from "@/shared/mocks/sala";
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

const seedMembers = (): SalaMember[] => [
  { company: demoDirectory[0], bps: 4500 }, // Vial Andina (no local)
  { company: demoDirectory[1], bps: 2000 }, // Logística Puna (local) → cupo 20% < 30%
  { company: demoDirectory[2], bps: 3500 }, // SegurNOA (no local)
];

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
  // Los pliegos cargados en la sesión viven en sessionStorage (store externo).
  const stored = useSyncExternalStore(
    subscribeStoredTenders,
    storedTenders,
    serverTenders,
  );
  const tender = (licitacion && findTender(licitacion, stored)) || DEFAULT_TENDER;

  const [members, setMembers] = useState<SalaMember[]>(seedMembers);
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
  const [representativeId, setRepresentativeId] = useState(
    () => seedMembers()[0].company.id,
  );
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
  // Snapshot de los datos usados al generar: si cambian, el contrato queda "viejo".
  const [snapshot, setSnapshot] = useState<ContractInput | null>(null);

  const [tx, setTx] = useState<TxPhase>("idle");
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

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

  function generate() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPhase("generating");
    setGenStep(0);
    setApprovedIds([]);
    setContractHash(null);
    // TODO(api): POST /api/consortia/:id/contract/generate → devuelve
    // draftId, version, sha256 y contentMdPreview (consortia.ts §generate).
    GEN_STEPS.forEach((_, i) =>
      timers.current.push(setTimeout(() => setGenStep(i), 800 * i)),
    );
    timers.current.push(
      setTimeout(async () => {
        setPhase("generated");
        setSnapshot(contractInput);
        const text = buildContractText(contractInput);
        const hash = await sha256(new TextEncoder().encode(text));
        setContractHash(hash);
      }, 800 * GEN_STEPS.length),
    );
  }

  function approve(company: DemoCompany) {
    setSigningId(company.id);
    // TODO(api): POST /api/consortia/:id/contract/approve { companyId, version }
    timers.current.push(
      setTimeout(() => {
        setApprovedIds((ids) =>
          ids.includes(company.id) ? ids : [...ids, company.id],
        );
        setSigningId(null);
      }, 750),
    );
  }

  function createConsortium() {
    setTx("preparing");
    // TODO(api): POST /api/consortia/:id/tx/create → la wallet firma y envía;
    // después POST /api/tx/confirm con la firma (arquitectura.md §4).
    timers.current.push(setTimeout(() => setTx("signing"), 500));
    timers.current.push(setTimeout(() => setTx("confirming"), 1000));
    timers.current.push(setTimeout(() => setTx("done"), 1500));
    timers.current.push(
      setTimeout(() => router.push("/consorcios/demo"), 2300),
    );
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
        className="glass reveal flex flex-col gap-3 rounded-2xl p-5 md:p-6"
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
            <h1 className="text-2xl font-medium tracking-tight">Sala de Armado</h1>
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
          directory={demoDirectory}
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
        className="glass reveal flex flex-col gap-4 rounded-2xl p-5 md:p-6"
        style={{ "--i": 3 } as React.CSSProperties}
      >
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
          <div className="flex flex-col gap-4 rounded-xl bg-background/60 p-4 sm:flex-row sm:items-center sm:justify-between">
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
            className="flex items-center gap-3 rounded-xl bg-background/60 px-4 py-3"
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
          <p className="flex items-center gap-2 rounded-xl bg-ok/10 px-4 py-3 text-sm text-ok">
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
