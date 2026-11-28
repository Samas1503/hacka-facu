import "server-only";
import { z } from "zod";
import { ContractFill } from "../ai/schemas";
import { TEMPLATE_UTE_1464 } from "../templates/ute-1464";

export { TEMPLATE_UTE_1464 };

const TOTAL_BPS = 10_000;
const USDC_DECIMALS = 6;
const USDC_AMOUNT = /^\d{1,12}(\.\d{1,6})?$/;

export const ContractMember = z.object({
  legalName: z.string().min(1).max(200),
  /** CUIT enmascarado (ej. "30-7******-9"); nunca el CUIT completo. */
  cuitMasked: z.string().min(1).max(20),
  isLocalJujuy: z.boolean(),
  shareBps: z.number().int().min(1).max(TOTAL_BPS),
  /** Aporte al fondo común en USDC, como string decimal (hasta 6 decimales). */
  fundAmountUsdc: z.string().regex(USDC_AMOUNT, "monto USDC inválido"),
});
export type ContractMember = z.infer<typeof ContractMember>;

export const ContractData = z
  .object({
    consortiumName: z.string().min(1).max(200),
    tenderTitle: z.string().min(1).max(300),
    miningCompany: z.string().min(1).max(200),
    members: z.array(ContractMember).min(2).max(20),
    representativeName: z.string().min(1).max(200),
    deadlineIso: z.string().datetime({ offset: true }),
    bidGuaranteePolicy: z.string().min(1).max(1000).nullable(),
  })
  .superRefine((data, ctx) => {
    const sum = data.members.reduce((acc, m) => acc + m.shareBps, 0);
    if (sum !== TOTAL_BPS) {
      ctx.addIssue({
        code: "custom",
        path: ["members"],
        message: `La suma de shareBps debe ser ${TOTAL_BPS} (es ${sum})`,
      });
    }
  });
export type ContractData = z.infer<typeof ContractData>;

export class ContractTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContractTemplateError";
  }
}

/** Valida `ContractData`; lanza `ContractTemplateError` si es inválido. */
export function assertContractData(data: ContractData): ContractData {
  const parsed = ContractData.safeParse(data);
  if (!parsed.success) {
    throw new ContractTemplateError(
      parsed.error.issues.map((i) => i.message).join("; "),
    );
  }
  return parsed.data;
}

/**
 * Normaliza un valor para insertarlo inline en el markdown: una sola línea,
 * sin delimitadores de placeholder ni marcadores de bloque que permitan
 * inyectar títulos o cláusulas.
 */
export function inline(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\{\{|\}\}/g, "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[#>\-*+\s]+/, "")
    .trim();
}

export function formatBps(bps: number): string {
  const pct = (bps / 100).toFixed(2).replace(".", ",");
  return `${pct} %`;
}

function toMicroUsdc(amount: string): bigint {
  const [int, frac = ""] = amount.split(".");
  return BigInt(int) * BigInt(10) ** BigInt(USDC_DECIMALS) + BigInt(frac.padEnd(USDC_DECIMALS, "0"));
}

function formatMicroUsdc(micro: bigint): string {
  const base = BigInt(10) ** BigInt(USDC_DECIMALS);
  const int = (micro / base).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const frac = (micro % base).toString().padStart(USDC_DECIMALS, "0").slice(0, 2);
  return `${int},${frac}`;
}

export function formatUsdc(amount: string): string {
  return formatMicroUsdc(toMicroUsdc(amount));
}

/** Fecha en hora de Argentina (UTC-3, sin horario de verano). Determinista. */
export function formatDeadline(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ` +
    `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} (hora de Argentina)`
  );
}

const DEFAULT_OBLIGATION =
  "Las prestaciones que surjan del pliego, en proporción a su participación.";

function obligationsFor(member: ContractMember, fill: ContractFill): string[] {
  const key = inline(member.legalName).toLowerCase();
  const entry = fill.resumenObligaciones.find(
    (o) => inline(o.companyName).toLowerCase() === key,
  );
  const items = (entry?.obligaciones ?? []).map(inline).filter(Boolean);
  return items.length > 0 ? items : [DEFAULT_OBLIGATION];
}

/**
 * Renderiza el contrato constitutivo (markdown) a partir de la plantilla fija.
 * Solo se reemplazan placeholders; las cláusulas legales no se modifican.
 * Reemplazo en una sola pasada: los valores insertados nunca se re-expanden.
 */
export function renderContract(data: ContractData, fill: ContractFill): string {
  const d = assertContractData(data);
  const parsedFill = ContractFill.safeParse(fill);
  if (!parsedFill.success) {
    throw new ContractTemplateError(
      `ContractFill inválido: ${parsedFill.error.issues.map((i) => i.message).join("; ")}`,
    );
  }
  const f = parsedFill.data;

  const totalMicro = d.members.reduce((acc, m) => acc + toMicroUsdc(m.fundAmountUsdc), BigInt(0));

  const values: Record<string, string> = {
    consortiumName: inline(d.consortiumName),
    tenderTitle: inline(d.tenderTitle),
    miningCompany: inline(d.miningCompany),
    objeto: inline(f.objeto),
    plazoMeses: String(f.plazoMeses),
    deadline: formatDeadline(d.deadlineIso),
    domicilioEspecial: inline(f.domicilioEspecial),
    representativeName: inline(d.representativeName),
    socios: d.members
      .map(
        (m) =>
          `- **${inline(m.legalName)}**, CUIT ${inline(m.cuitMasked)}` +
          (m.isLocalJujuy ? ", proveedor local de la Provincia de Jujuy" : ""),
      )
      .join("\n"),
    fondoComun: d.members
      .map((m) => `- ${inline(m.legalName)}: ${formatUsdc(m.fundAmountUsdc)} USDC`)
      .join("\n"),
    totalFondoUsdc: formatMicroUsdc(totalMicro),
    participaciones: d.members
      .map((m) => `- ${inline(m.legalName)}: ${formatBps(m.shareBps)} (${m.shareBps} bps)`)
      .join("\n"),
    obligaciones: d.members
      .map(
        (m) =>
          `- **${inline(m.legalName)}**: ${obligationsFor(m, f).join("; ")}.`.replace(
            /\.\.$/,
            ".",
          ),
      )
      .join("\n"),
    bidGuaranteePolicy: d.bidGuaranteePolicy
      ? inline(d.bidGuaranteePolicy)
      : "la que establezca el pliego; su costo se soporta en proporción a las participaciones.",
  };

  return TEMPLATE_UTE_1464.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = values[key];
    if (value === undefined) {
      throw new ContractTemplateError(`Placeholder sin valor: {{${key}}}`);
    }
    return value;
  });
}
