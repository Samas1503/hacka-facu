import "server-only";
import {
  consortiaRepo,
  txLogRepo,
  type TxLogEntry,
} from "@hacka/db/repos";
import type { TxKind } from "@hacka/shared/domain";
import {
  type ConsortiumForYield,
  type ConsortiumYieldReader,
} from "@/server/services/matching.deps";
import { getAppDb } from "./db";

// Adaptador Drizzle de ConsortiumYieldReader (matching.deps.ts).
// TenderReader y AttestationsReader se resuelven con wrappers sobre
// TendersStore (#19) y AttestationsStore (#16); consorcios aún no tiene
// store (TODO(#20)).

const TERMINAL_STATUSES = new Set(["REFUNDED", "CLOSED", "LOST"]);
const CLOSING_KINDS: ReadonlySet<TxKind> = new Set([
  "REFUND_EXPIRED",
  "SET_OUTCOME",
  "RELEASE_FUND",
]);
const POST_SEAL_STATUSES = new Set(["SEALED", "AWARDED", "LOST", "CLOSED"]);

function latestVerifiedAt(entries: TxLogEntry[], kinds: ReadonlySet<TxKind>): Date | null {
  let latest: Date | null = null;
  for (const e of entries) {
    if (e.status !== "CONFIRMED" || !kinds.has(e.kind)) continue;
    if (!latest || e.verifiedAt > latest) latest = e.verifiedAt;
  }
  return latest;
}

/**
 * `consortia` no tiene columnas `sealed_at`/`closed_at`, así que se derivan:
 * - `sealedAt`: `verified_at` del último `SIGN_AND_FUND` confirmado en `tx_log`
 *   (la última firma es la que completa el fondeo y sella); si no hay tx_log
 *   (p. ej. datos del seed), `updated_at` del consorcio.
 * - `closedAt` (solo estados REFUNDED/CLOSED/LOST): `verified_at` del último
 *   `REFUND_EXPIRED`/`SET_OUTCOME`/`RELEASE_FUND` confirmado, o `updated_at`.
 * Un REFUNDED nunca sellado (refund desde OPEN) queda con `sealedAt = null`.
 */
export class DrizzleConsortiumYieldReader implements ConsortiumYieldReader {
  async getForYield(consortiumId: string): Promise<ConsortiumForYield | null> {
    const db = getAppDb();
    const row = await consortiaRepo(db).findById(consortiumId);
    if (!row) return null;
    const [txs, members] = await Promise.all([
      txLogRepo(db).listByEntity(consortiumId),
      consortiaRepo(db).listMembers(consortiumId),
    ]);

    const lastSign = latestVerifiedAt(txs, new Set<TxKind>(["SIGN_AND_FUND"]));
    let sealedAt: Date | null = null;
    if (POST_SEAL_STATUSES.has(row.status)) {
      sealedAt = lastSign ?? row.updatedAt;
    } else if (row.status === "REFUNDED") {
      // Solo se selló si todas las firmas llegaron antes del refund.
      const allSigned = members.length > 0 && members.every((m) => m.signedAt);
      sealedAt = allSigned ? (lastSign ?? null) : null;
    }

    const closedAt = TERMINAL_STATUSES.has(row.status)
      ? (latestVerifiedAt(txs, CLOSING_KINDS) ?? row.updatedAt)
      : null;

    return {
      status: row.status,
      fundTotal: row.fundTotal,
      sealedAt,
      closedAt,
      memberCompanyIds: members.map((m) => m.companyId),
    };
  }
}
