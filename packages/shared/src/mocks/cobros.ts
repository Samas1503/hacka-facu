// Datos sintéticos de Cobros (issue #25) mientras no hay API: GET /api/consortia/:id/payments
// y GET /api/consortia/:id/expenses. Mismo reparto 45/35/20 que /inicio.

/** Consorcio adjudicado que aparece en Cobros y en /verify. */
export const cobrosConsortium = {
  id: "4f6a2c1e-9b3d-4e5a-8c7f-0a1b2c3d4e5f",
  name: "UTE Transporte de Personal Olaroz",
  tender:
    "Licitación 2026-071 · Servicio de transporte de personal — Mina Olaroz",
  status: "AWARDED" as const,
  pda: "UTEo1aroz9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGY",
  /** fee de la plataforma (config.fee_bps): 0,5% */
  feeBps: 50,
  /** reserva para gastos comunes sobre el neto (reserve_bps): 10% */
  reserveBps: 1000,
  reserveVault: "ReserveVau1tUTEo1arozCw87d97TXJSDpbD5jBkhe",
  expensePayees: [
    {
      wallet: "HormigonAnd1no111111111111111111111111111",
      label: "Subcontratista · Hormigón Andino",
    },
    {
      wallet: "DGRJujuy111111111111111111111111111111111",
      label: "Impuestos · DGR Jujuy",
    },
    {
      wallet: "YPFServ1cios1111111111111111111111111111",
      label: "Combustible · YPF Agencia",
    },
  ],
  members: [
    {
      roleId: "pyme1",
      name: "Vial Andina SRL",
      short: "Vial",
      bps: 4500,
      isLocal: false,
    },
    {
      roleId: "pyme2",
      name: "Logística Puna SA",
      short: "Puna",
      bps: 3500,
      isLocal: true,
    },
    {
      roleId: "pyme3",
      name: "SegurNOA",
      short: "SegurNOA",
      bps: 2000,
      isLocal: false,
    },
  ],
} as const;

export type CobrosMember = (typeof cobrosConsortium.members)[number];

/**
 * Reparto en cascada igual que `distribute_payment` (contratos.md):
 * fee sobre el bruto, reserva sobre el neto, socios por bps y el remanente
 * al último para que el total cuadre exacto. Cuentas en unidades mínimas
 * (1e-6 USDC) como hace el programa on-chain.
 */
export function cascadeSplit(
  amount: number,
  feeBps = cobrosConsortium.feeBps,
  reserveBps = cobrosConsortium.reserveBps,
  bps: readonly number[] = cobrosConsortium.members.map((m) => m.bps),
): { fee: number; reserve: number; distributable: number; shares: number[] } {
  const micro = Math.round(amount * 1_000_000);
  const fee = Math.floor((micro * feeBps) / 10_000);
  const net = micro - fee;
  const reserve = Math.floor((net * reserveBps) / 10_000);
  const distributable = net - reserve;
  const sharesMicro = bps.map((b, i) =>
    i === bps.length - 1 ? 0 : Math.floor((distributable * b) / 10_000),
  );
  sharesMicro[bps.length - 1] =
    distributable - sharesMicro.reduce((a, x) => a + x, 0);
  const usdc = (u: number) => u / 1_000_000;
  return {
    fee: usdc(fee),
    reserve: usdc(reserve),
    distributable: usdc(distributable),
    shares: sharesMicro.map(usdc),
  };
}

export type CobroPayment = {
  id: string;
  label: string;
  reference: string;
  amount: number;
  fee: number;
  reserve: number;
  /** Alineado con `cobrosConsortium.members`. */
  shares: number[];
  txSignature: string;
  confirmedAt: string;
};

const HISTORY: { amount: number; at: string; sig: string }[] = [
  { amount: 21000, at: "2026-04-30T15:20:00.000Z", sig: "jBoDTf3PK91Tf9HdDbyRwMHomwPfsVHD5T5jRsuFu37PDy9ZBD1bqdVuFXjBTuoTwKyVZhdh1jhf1sDBwsh95FH" },
  { amount: 28500, at: "2026-05-31T18:10:00.000Z", sig: "eTuB1odZy19XqKo1KBZ1H3HVooM33mX3TRqBhhuFhofMDuPRqZy3oo7H31ZR57oX7o3bK5yM51juTwfZjMfXhDu" },
  { amount: 26000, at: "2026-06-30T14:45:00.000Z", sig: "Z1qjusjddBy95DsFdHZZq3FZKD57Bq1uqHjZ7VPP3oFf7DKVmmhHb5TK1KPD3FM3HjRX7bDVfoBoXjXo79Pw1uK" },
  { amount: 34000, at: "2026-07-31T17:30:00.000Z", sig: "c93jmfyMusTbhRsPKsfDdo1Kw1jPwDRb3jKBwXMyfVyRuVjVFuToD13dTdPXKRDuujqBsBjjP3XoyyMoKKHZMuj" },
  { amount: 39500, at: "2026-08-29T16:15:00.000Z", sig: "XHDmXRPVBPH1D3j3bZMs1jwjhwsMbbhyPh9oXZRR5sDMH7F1ZZDybbswsyP7KoPhKP97fZd5omVHwm1hXHsMhT5" },
  { amount: 37000, at: "2026-09-30T19:00:00.000Z", sig: "Smy5osZhVMh93Dhj3H9wmDVmhK1yf3hbf5hK9ys1mXfm1RVMKjDBMouRZTZFfDjmhmT7BTXBMRPVu1HP9RV7Rq3" },
  { amount: 44000, at: "2026-10-15T15:40:00.000Z", sig: "V7FHPDmm91dThq7VyTmhowTRhsZ5FF7h1PM3RRs7j9BZ17o5jKdZ7V1oTjooHoVM5qMoV3m39ufXfd5wjTVqMZB" },
  { amount: 41000, at: "2026-11-05T17:55:00.000Z", sig: "QFTHPwRmX7XbsmwHqZ9oKbRBHKqfRHFbMKMBBD9KKDKfq7BD7yKmDMjyTHFRuF7XbwRswowFFqMfysmoRsfFjfM" },
  { amount: 50000, at: "2026-11-21T18:35:00.000Z", sig: "KbPbo3H3HVfw7b1DduZ95KFhojZTZwdohqhMRRmdXHm3DhyFPVjbjdqhhXHZsHdFRVbMmsKdRMBRsbfbw7TVj3f" },
];

/** Historial: certificados C1..C9, montos iguales a demoPaymentHistory de /inicio. */
export const demoCobros: CobroPayment[] = HISTORY.map((h, i) => {
  const s = cascadeSplit(h.amount);
  return {
    id: `cert-${i + 1}`,
    label: `C${i + 1}`,
    reference: `Certificado de obra N.º ${i + 1}`,
    amount: h.amount,
    fee: s.fee,
    reserve: s.reserve,
    shares: s.shares,
    txSignature: h.sig,
    confirmedAt: h.at,
  };
});

export type ReserveExpense = {
  id: string;
  payee: string;
  payeeLabel: string;
  amount: number;
  reference: string;
  txSignature: string;
  paidAt: string;
};

export const demoExpenses: ReserveExpense[] = [
  {
    id: "exp-1",
    payee: cobrosConsortium.expensePayees[0].wallet,
    payeeLabel: cobrosConsortium.expensePayees[0].label,
    amount: 2500,
    reference: "EXP-2026-031 · hormigón bases tendido",
    txSignature:
      "NwZsKh3BF5fKoTdRXRThqM5jDMqXTDoXmRfFdmouFD5juT13VX9ufoDs3MZwTwTsBd3Dfw5Pu3ZoPwfoR9KmyDd",
    paidAt: "2026-10-02T14:20:00.000Z",
  },
  {
    id: "exp-2",
    payee: cobrosConsortium.expensePayees[1].wallet,
    payeeLabel: cobrosConsortium.expensePayees[1].label,
    amount: 1800,
    reference: "EXP-2026-042 · ingresos brutos 3.º trim.",
    txSignature:
      "HDfq1d5Bwydh1VhsTjmZ5Bo1uoDdRfT7BVfVT7qPboowF77DfF5XuRRwy3hu13PRs3VRoTo5ofT1bHRP5mRVZu1",
    paidAt: "2026-10-28T16:05:00.000Z",
  },
  {
    id: "exp-3",
    payee: cobrosConsortium.expensePayees[2].wallet,
    payeeLabel: cobrosConsortium.expensePayees[2].label,
    amount: 950,
    reference: "EXP-2026-051 · combustible flota",
    txSignature:
      "CZXBB75BXbMmyHsqjR3ZyDXdufDX3qyHMyVj3ZdjjsfXMFMFmFXHqmTRVMZVKjmFsKuVhZVVHymuqZMMoqsdoqf",
    paidAt: "2026-11-12T13:45:00.000Z",
  },
];

/** Saldo del reserve vault = Σ reserva de cobros − Σ gastos. */
export function reserveBalance(payments: CobroPayment[], expenses: ReserveExpense[]) {
  return (
    payments.reduce((a, p) => a + p.reserve, 0) -
    expenses.reduce((a, e) => a + e.amount, 0)
  );
}
