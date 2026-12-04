import "server-only";
import type { Session } from "@/server/auth/session";
import { AppError } from "@/server/errors";
import type { CompaniesStore } from "@/server/ports/companies";
import type { ConsortiumYieldResponse } from "@hacka/shared/api/yield";
import type { ConsortiumStatus } from "@hacka/shared/domain";
import type { ConsortiumForYield, ConsortiumYieldReader } from "./matching.deps";

// Yield SIMULADO del Fondo Común (arquitectura.md §3.7, parte de #28).
// Solo lectura: no toca la cadena ni mueve fondos.

// BigInt(...) en vez de literales `n`: el tsconfig apunta a < ES2020.
const ZERO = BigInt(0);
const MS_PER_YEAR = BigInt(365 * 24 * 60 * 60 * 1000);
const BPS_DENOMINATOR = BigInt(10_000);
const PRE_SEAL: ReadonlySet<ConsortiumStatus> = new Set(["DRAFT", "OPEN"]);
const STOPPED: ReadonlySet<ConsortiumStatus> = new Set(["REFUNDED", "CLOSED", "LOST"]);

/**
 * accrued = principal × apyBps / 10000 × días / 365, en bigint y truncado a la
 * unidad mínima USDC. Los días se cuentan con precisión de milisegundo
 * (días fraccionarios) para que el contador avance en la UI.
 */
export function accruedYield(principal: bigint, apyBps: number, elapsedMs: number): bigint {
  if (principal <= ZERO || apyBps <= 0 || elapsedMs <= 0) return ZERO;
  return (principal * BigInt(apyBps) * BigInt(Math.floor(elapsedMs))) / (BPS_DENOMINATOR * MS_PER_YEAR);
}

export function estimateYield(
  c: ConsortiumForYield,
  apyBps: number,
  now: Date,
): ConsortiumYieldResponse {
  const principal = c.fundTotal.toString();
  if (PRE_SEAL.has(c.status) || !c.sealedAt) {
    return { principal, apyBps, accrued: "0", since: null, simulated: true };
  }
  // Se detiene al cerrar; si falta closedAt en un estado terminal, no rinde nada.
  const end = STOPPED.has(c.status) ? (c.closedAt ?? c.sealedAt) : c.closedAt ?? now;
  const until = end < now ? end : now;
  const elapsed = until.getTime() - c.sealedAt.getTime();
  return {
    principal,
    apyBps,
    accrued: accruedYield(c.fundTotal, apyBps, elapsed).toString(),
    since: c.sealedAt.toISOString(),
    simulated: true,
  };
}

export class YieldService {
  constructor(
    private readonly deps: {
      consortia: ConsortiumYieldReader;
      companies: Pick<CompaniesStore, "isMember">;
      apyBps: () => number;
      now?: () => Date;
    },
  ) {}

  /** `actor` presente → exige ser miembro de alguna empresa socia (o attester). */
  async estimate(
    consortiumId: string,
    actor?: Pick<Session, "userId" | "role">,
  ): Promise<ConsortiumYieldResponse> {
    const c = await this.deps.consortia.getForYield(consortiumId);
    if (!c) throw new AppError("NOT_FOUND", "Consorcio no encontrado");
    if (actor && actor.role !== "attester") {
      // TODO(#20): usar el chequeo de membresía de ConsortiaStore/ConsortiumService.
      let member = false;
      for (const companyId of c.memberCompanyIds) {
        if (await this.deps.companies.isMember(companyId, actor.userId)) {
          member = true;
          break;
        }
      }
      if (!member) throw new AppError("FORBIDDEN", "No sos miembro de este consorcio");
    }
    return estimateYield(c, this.deps.apyBps(), this.deps.now?.() ?? new Date());
  }
}
