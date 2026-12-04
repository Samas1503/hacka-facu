// Reparto de un cobro — docs/architecture/blockchain/contratos.md §4 (`distribute_payment`).
// Función pura e isomorfa (front para previsualizar, backend y checkeo):
//   fee          = amount * fee_bps / 10_000            → treasury
//   reserve      = (amount - fee) * reserve_bps / 10_000 → reserve vault (P1, cascada)
//   distributable = amount - fee - reserve
//   share_i      = distributable * bps_i / 10_000  (i < n-1, por `position`)
//   último       = distributable - Σ share_i       (el remanente, cuadra exacto)
// Todo en bigint (división entera = truncamiento, igual que u128 on-chain).

export const BPS_DENOMINATOR = 10_000;

/** Fee de la plataforma en bps. TODO: leer de `config.fee_bps` on-chain. */
export const PLATFORM_FEE_BPS = 50;

/** Tope on-chain de la reserva (contratos.md §4, `ReserveTooHigh`). */
export const MAX_RESERVE_BPS = 3_000;

export interface SplitMember {
  shareBps: number;
  position: number;
}

export interface SplitInput {
  amount: bigint;
  feeBps: number;
  /** 0 = sin cascada (P0). */
  reserveBps?: number;
  members: SplitMember[];
}

export interface SplitResult {
  fee: bigint;
  reserve: bigint;
  distributable: bigint;
  /** Mismo orden que `members` de entrada. */
  shares: bigint[];
}

function assertBps(name: string, v: number, max: number): void {
  if (!Number.isInteger(v) || v < 0 || v > max) {
    throw new RangeError(`${name} debe ser un entero entre 0 y ${max}`);
  }
}

export function computeSplit(input: SplitInput): SplitResult {
  const { amount, feeBps, members } = input;
  const reserveBps = input.reserveBps ?? 0;

  if (amount <= BigInt(0)) throw new RangeError("amount debe ser > 0");
  assertBps("feeBps", feeBps, BPS_DENOMINATOR);
  assertBps("reserveBps", reserveBps, MAX_RESERVE_BPS);
  if (members.length === 0) throw new RangeError("se necesita al menos un miembro");

  let totalBps = 0;
  const positions = new Set<number>();
  for (const m of members) {
    if (!Number.isInteger(m.shareBps) || m.shareBps <= 0) {
      throw new RangeError("shareBps debe ser un entero > 0");
    }
    if (positions.has(m.position)) throw new RangeError("position duplicada");
    positions.add(m.position);
    totalBps += m.shareBps;
  }
  if (totalBps !== BPS_DENOMINATOR) {
    throw new RangeError(`Σ shareBps debe ser ${BPS_DENOMINATOR} (es ${totalBps})`);
  }

  const denom = BigInt(BPS_DENOMINATOR);
  const fee = (amount * BigInt(feeBps)) / denom;
  const net = amount - fee;
  const reserve = (net * BigInt(reserveBps)) / denom;
  const distributable = net - reserve;

  // Orden on-chain: por position ASC; el último recibe el remanente.
  const order = members
    .map((m, idx) => ({ idx, position: m.position, bps: m.shareBps }))
    .sort((a, b) => a.position - b.position);

  const shares = new Array<bigint>(members.length).fill(BigInt(0));
  let assigned = BigInt(0);
  order.forEach((m, i) => {
    if (i < order.length - 1) {
      const s = (distributable * BigInt(m.bps)) / denom;
      shares[m.idx] = s;
      assigned += s;
    } else {
      shares[m.idx] = distributable - assigned;
    }
  });

  return { fee, reserve, distributable, shares };
}
