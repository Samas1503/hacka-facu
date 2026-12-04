// Datos sintéticos para el front mientras la API no esté lista (NEXT_PUBLIC_USE_MOCKS=1).
export type MemberState = "signed" | "pending";

export const demoConsortium = {
  name: "UTE Mantenimiento Caminos Salar",
  tender: "Licitación 2026-114 · Mantenimiento de caminos y transporte de personal",
  miningCompany: "Minera demo (Devnet)",
  status: "OPEN" as const,
  pda: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
  // SHA-256 real de public/demo/contrato-demo-v1.pdf
  contractHash: "6d9b647dc6bb683f68fbc81b68762ddfc808b1a108c91103d7ce7bc8f80c40f9",
  deadline: "2026-11-29T18:00:00-03:00",
  requiredLocalBps: 3000,
  members: [
    { roleId: "pyme1", name: "Vial Andina SRL", city: "Córdoba", bps: 4500, isLocal: false, fund: 9000, state: "signed" as MemberState },
    { roleId: "pyme2", name: "Logística Puna SA", city: "San Salvador de Jujuy", bps: 3500, isLocal: true, fund: 7000, state: "signed" as MemberState },
    { roleId: "pyme3", name: "SegurNOA", city: "Salta", bps: 2000, isLocal: false, fund: 4000, state: "pending" as MemberState },
  ],
};

export type DemoConsortium = typeof demoConsortium;

// 50.000 USDC con fee 50 bps y reserva 1.000 bps (ver docs/architecture/blockchain/contratos.md, cascada).
export const demoPayment = {
  consortium: "UTE Transporte de Personal Olaroz",
  reference: "Certificado de obra N.º 9",
  amount: 50000,
  fee: 250,
  reserve: 4975,
  shares: [
    { name: "Vial Andina SRL", amount: 20148.75 },
    { name: "Logística Puna SA", amount: 15671.25 },
    { name: "SegurNOA", amount: 8955 },
  ],
};

// Historial de cobros por certificado de obra (USDC), el último es demoPayment.
export const demoPaymentHistory = [
  { label: "C1", amount: 21000 },
  { label: "C2", amount: 28500 },
  { label: "C3", amount: 26000 },
  { label: "C4", amount: 34000 },
  { label: "C5", amount: 39500 },
  { label: "C6", amount: 37000 },
  { label: "C7", amount: 44000 },
  { label: "C8", amount: 41000 },
  { label: "C9", amount: 50000 },
];
