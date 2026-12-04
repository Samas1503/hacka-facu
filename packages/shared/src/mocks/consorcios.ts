// Datos sintéticos de /consorcios mientras la API no esté lista (issue #22).
// Reusa shared/mocks/demo.ts para el consorcio `demo` y suma los demás estados
// de la máquina on-chain (docs/architecture/blockchain/contratos.md §3).
import type { ConsortiumStatus } from "../domain";
import { demoConsortium } from "./demo";

export type ConsortiumMember = {
  roleId: string; // rol demo que controla a la empresa (pyme1/pyme2/pyme3)
  name: string;
  city: string;
  bps: number;
  isLocal: boolean;
  fund: number; // aporte al Fondo Común en USDC
  state: "signed" | "pending";
  signTx?: string; // firma de la tx sign_and_fund
};

export type ConsortiumEvent = {
  label: string;
  detail?: string;
  at: string; // ISO
  tx: string;
};

export type ConsortiumMock = {
  id: string;
  name: string;
  tender: string;
  miningCompany: string;
  status: ConsortiumStatus;
  pda: string;
  vault: string;
  contractHash: string;
  bidPolicy: string; // N.º de póliza de la Garantía de Oferta (dato, no custodiado)
  deadline: string; // ISO
  /** true si el plazo ya venció (marca estática del mock, el detalle lo mide en vivo). */
  deadlinePassed?: boolean;
  requiredLocalBps: number;
  representativeRoleId: string;
  createdAt: string;
  sealedAt?: string;
  closedAt?: string;
  members: ConsortiumMember[];
  events: ConsortiumEvent[];
  lastPaymentAmount?: number;
  lastPaymentAt?: string;
};

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Firma de tx base58 determinista a partir de una semilla (solo para mocks). */
export function fakeTx(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  let out = "";
  for (let i = 0; i < 88; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    out += B58[state % 58];
  }
  return out;
}

const ev = (label: string, at: string, tx: string, detail?: string): ConsortiumEvent => ({
  label,
  detail,
  at,
  tx,
});

const member = (
  roleId: string,
  name: string,
  city: string,
  bps: number,
  isLocal: boolean,
  fund: number,
  state: "signed" | "pending",
  signSeed?: string,
): ConsortiumMember => ({
  roleId,
  name,
  city,
  bps,
  isLocal,
  fund,
  state,
  signTx: state === "signed" ? fakeTx(signSeed ?? `sign-${name}`) : undefined,
});

// Mismas empresas que shared/mocks/demo.ts (rol demo → razón social).
const VIAL = { name: "Vial Andina SRL", city: "Córdoba", local: false };
const PUNA = { name: "Logística Puna SA", city: "San Salvador de Jujuy", local: true };
const NOA = { name: "SegurNOA", city: "Salta", local: false };

// ---------------------------------------------------------------- demo (OPEN)
// El consorcio de shared/mocks/demo.ts: /consorcios/demo lo muestra tal cual.
const demo: ConsortiumMock = {
  id: "demo",
  name: demoConsortium.name,
  tender: demoConsortium.tender,
  miningCompany: demoConsortium.miningCompany,
  status: demoConsortium.status,
  pda: demoConsortium.pda,
  vault: "Fvnd7kP3sUgarTxd3vQ1mB9eR2oL8yN5cW6zA4hJkDmPX",
  contractHash: demoConsortium.contractHash,
  bidPolicy: "Póliza 440-77-118833",
  deadline: demoConsortium.deadline,
  requiredLocalBps: demoConsortium.requiredLocalBps,
  representativeRoleId: "pyme1",
  createdAt: "2026-11-24T14:20:00-03:00",
  members: demoConsortium.members.map((m) => ({
    roleId: m.roleId,
    name: m.name,
    city: m.city,
    bps: m.bps,
    isLocal: m.isLocal,
    fund: m.fund,
    state: m.state,
    signTx: m.state === "signed" ? fakeTx(`sign-${m.name}-demo`) : undefined,
  })),
  events: [
    ev("Consorcio creado en Solana", "2026-11-24T14:20:00-03:00", fakeTx("create-demo"), "create_consortium"),
    ev("Vial Andina SRL firmó y depositó", "2026-11-24T16:02:00-03:00", fakeTx("sign-Vial Andina SRL-demo"), "9.000 USDC al Fondo Común"),
    ev("Logística Puna SA firmó y depositó", "2026-11-25T09:41:00-03:00", fakeTx("sign-Logística Puna SA-demo"), "7.000 USDC al Fondo Común"),
  ],
};

// ------------------------------------------------- combustible (OPEN, vencido)
const combustible: ConsortiumMock = {
  id: "combustible",
  name: "UTE Logística de Combustible Puna",
  tender: "Licitación 2026-097 · Acopio y transporte de combustible",
  miningCompany: "Minera demo (Devnet)",
  status: "OPEN",
  pda: "8rTqKx9sVbD2wYf5uJhN7mG4cPeA6zL3nRkB1dS9tXoW",
  vault: "6xWpLm2vQyH9rTk4jD7uNbG3fZsA8cE5hK1nP9wRtYqM",
  // SHA-256 real de public/demo/contrato-combustible-v1.pdf
  contractHash: "e4e11af57b154823a1deb251e96a0475e7d727c59005560fa0998f563ed797da",
  bidPolicy: "Póliza 440-77-119012",
  deadline: "2026-11-20T18:00:00-03:00", // venció sin todas las firmas
  deadlinePassed: true,
  requiredLocalBps: 3000,
  representativeRoleId: "pyme2",
  createdAt: "2026-11-10T10:05:00-03:00",
  members: [
    member("pyme1", VIAL.name, VIAL.city, 4000, VIAL.local, 10000, "signed", "sign-vial-comb"),
    member("pyme2", PUNA.name, PUNA.city, 3500, PUNA.local, 8000, "signed", "sign-puna-comb"),
    member("pyme3", NOA.name, NOA.city, 2500, NOA.local, 5000, "pending"),
  ],
  events: [
    ev("Consorcio creado en Solana", "2026-11-10T10:05:00-03:00", fakeTx("create-comb"), "create_consortium"),
    ev("Vial Andina SRL firmó y depositó", "2026-11-11T11:30:00-03:00", fakeTx("sign-vial-comb"), "10.000 USDC al Fondo Común"),
    ev("Logística Puna SA firmó y depositó", "2026-11-12T15:12:00-03:00", fakeTx("sign-puna-comb"), "8.000 USDC al Fondo Común"),
  ],
};

// ---------------------------------------------------------- campamento (SEALED)
const campamento: ConsortiumMock = {
  id: "campamento",
  name: "UTE Catering y Campamento Susques",
  tender: "Licitación 2026-088 · Servicio integral de campamento",
  miningCompany: "Minera demo (Devnet)",
  status: "SEALED",
  pda: "3mGqR7vXsK2dNwT5yH8cJzP4uL9fBeA6nM1hS5tW9rDk",
  vault: "9tDwK4sRyH7vXmN2cQ5gJzB8uL3fEeA6nP1hS9wT5kMd",
  // SHA-256 real de public/demo/contrato-campamento-v1.pdf
  contractHash: "c6c440aa18b1fa27452a72c049d64b8a28ed71a3faee9c8f4423d04504570c73",
  bidPolicy: "Póliza 440-77-118455",
  deadline: "2026-11-22T18:00:00-03:00",
  requiredLocalBps: 3000,
  representativeRoleId: "pyme2",
  createdAt: "2026-11-14T09:00:00-03:00",
  sealedAt: "2026-11-19T17:36:00-03:00",
  members: [
    member("pyme1", VIAL.name, VIAL.city, 3000, VIAL.local, 6000, "signed", "sign-vial-camp"),
    member("pyme2", PUNA.name, PUNA.city, 5000, PUNA.local, 12000, "signed", "sign-puna-camp"),
    member("pyme3", NOA.name, NOA.city, 2000, NOA.local, 4000, "signed", "sign-noa-camp"),
  ],
  events: [
    ev("Consorcio creado en Solana", "2026-11-14T09:00:00-03:00", fakeTx("create-camp"), "create_consortium"),
    ev("Logística Puna SA firmó y depositó", "2026-11-15T10:22:00-03:00", fakeTx("sign-puna-camp"), "12.000 USDC al Fondo Común"),
    ev("Vial Andina SRL firmó y depositó", "2026-11-16T18:47:00-03:00", fakeTx("sign-vial-camp"), "6.000 USDC al Fondo Común"),
    ev("SegurNOA firmó y depositó", "2026-11-19T17:36:00-03:00", fakeTx("sign-noa-camp"), "4.000 USDC al Fondo Común"),
    ev("Consorcio sellado", "2026-11-19T17:36:00-03:00", fakeTx("seal-camp"), "ConsortiumSealed · firmaron los 3 socios"),
  ],
};

// ------------------------------------------------------------- olaroz (AWARDED)
// Coincide con shared/mocks/demo.ts (demoPayment/demoPaymentHistory).
const olaroz: ConsortiumMock = {
  id: "olaroz",
  name: "UTE Transporte de Personal Olaroz",
  tender: "Licitación 2026-071 · Transporte de personal al salar",
  miningCompany: "Minera demo (Devnet)",
  status: "AWARDED",
  pda: "5kNvCx8wQpT2zJh6mG4uDbY9rS3fAeK7nL1cP5tW8dMg",
  vault: "4wMqS9vRtY3uNhK2jD6gGxB8cZ5fAeL7nP1hT4wS9kQm",
  // SHA-256 real de public/demo/contrato-olaroz-v1.pdf
  contractHash: "de8bee742c4e2865699799bab0a90bbb76ca57f5c05fb6228f0d06260e6ccb7d",
  bidPolicy: "Póliza 440-77-117890",
  deadline: "2026-11-08T18:00:00-03:00",
  requiredLocalBps: 3000,
  representativeRoleId: "pyme1",
  createdAt: "2026-10-28T11:15:00-03:00",
  sealedAt: "2026-11-03T16:04:00-03:00",
  members: [
    member("pyme1", VIAL.name, VIAL.city, 4500, VIAL.local, 13500, "signed", "sign-vial-ola"),
    member("pyme2", PUNA.name, PUNA.city, 3500, PUNA.local, 10500, "signed", "sign-puna-ola"),
    member("pyme3", NOA.name, NOA.city, 2000, NOA.local, 6000, "signed", "sign-noa-ola"),
  ],
  events: [
    ev("Consorcio creado en Solana", "2026-10-28T11:15:00-03:00", fakeTx("create-ola"), "create_consortium"),
    ev("Vial Andina SRL firmó y depositó", "2026-10-29T09:10:00-03:00", fakeTx("sign-vial-ola"), "13.500 USDC al Fondo Común"),
    ev("Logística Puna SA firmó y depositó", "2026-10-30T14:55:00-03:00", fakeTx("sign-puna-ola"), "10.500 USDC al Fondo Común"),
    ev("SegurNOA firmó y depositó", "2026-11-03T16:04:00-03:00", fakeTx("sign-noa-ola"), "6.000 USDC al Fondo Común"),
    ev("Consorcio sellado", "2026-11-03T16:04:00-03:00", fakeTx("seal-ola"), "ConsortiumSealed · firmaron los 3 socios"),
    ev("Adjudicado por la minera", "2026-11-10T12:00:00-03:00", fakeTx("outcome-ola"), "set_outcome(awarded)"),
    ev("Pago distribuido · Certificado de obra N.º 9", "2026-11-21T10:18:00-03:00", fakeTx("pay-ola-9"), "50.000 USDC · reparto 45/35/20"),
  ],
  lastPaymentAmount: 50000,
  lastPaymentAt: "2026-11-21T10:18:00-03:00",
};

// --------------------------------------------------------- pozuelos (LOST)
const pozuelos: ConsortiumMock = {
  id: "pozuelos",
  name: "UTE Movimiento de Suelos Pozuelos",
  tender: "Licitación 2026-055 · Obras preliminares y movimiento de suelos",
  miningCompany: "Minera demo (Devnet)",
  status: "LOST",
  pda: "2jLcPw6xQrS4yKh9nG7vEbZ3tD5fAmN8cL1dP6wT4gRk",
  vault: "8tMqW2vRyU6xNjK4hD9gFcB7cA5fEeL3nP1hS8wT6kZd",
  // SHA-256 real de public/demo/contrato-pozuelos-v1.pdf
  contractHash: "c7c5086a84771894dab5d989c3481d86d7da3d1ca60556b9cdd7be2adcb983bd",
  bidPolicy: "Póliza 440-77-117344",
  deadline: "2026-10-30T18:00:00-03:00",
  requiredLocalBps: 3000,
  representativeRoleId: "pyme2",
  createdAt: "2026-10-19T15:40:00-03:00",
  sealedAt: "2026-10-26T11:48:00-03:00",
  members: [
    member("pyme1", VIAL.name, VIAL.city, 3500, VIAL.local, 7000, "signed", "sign-vial-poz"),
    member("pyme2", PUNA.name, PUNA.city, 4000, PUNA.local, 9000, "signed", "sign-puna-poz"),
    member("pyme3", NOA.name, NOA.city, 2500, NOA.local, 4500, "signed", "sign-noa-poz"),
  ],
  events: [
    ev("Consorcio creado en Solana", "2026-10-19T15:40:00-03:00", fakeTx("create-poz"), "create_consortium"),
    ev("Logística Puna SA firmó y depositó", "2026-10-20T10:33:00-03:00", fakeTx("sign-puna-poz"), "9.000 USDC al Fondo Común"),
    ev("Vial Andina SRL firmó y depositó", "2026-10-22T16:20:00-03:00", fakeTx("sign-vial-poz"), "7.000 USDC al Fondo Común"),
    ev("SegurNOA firmó y depositó", "2026-10-26T11:48:00-03:00", fakeTx("sign-noa-poz"), "4.500 USDC al Fondo Común"),
    ev("Consorcio sellado", "2026-10-26T11:48:00-03:00", fakeTx("seal-poz"), "ConsortiumSealed · firmaron los 3 socios"),
    ev("No adjudicado", "2026-11-06T09:15:00-03:00", fakeTx("outcome-poz"), "set_outcome(lost)"),
  ],
};

// ------------------------------------------------------------- agua (REFUNDED)
const agua: ConsortiumMock = {
  id: "agua",
  name: "UTE Perforación y Agua Puna",
  tender: "Licitación 2026-062 · Perforaciones de monitoreo",
  miningCompany: "Minera demo (Devnet)",
  status: "REFUNDED",
  pda: "6hRcVn4wPsT2zKm8xG5vFbY9rD3eAjL7cN1dQ6wS4gHk",
  vault: "3wNpT8sRvY6uKhL2jD4gGcB7cA9fEmL5nP1hS3wT8kXd",
  // SHA-256 real de public/demo/contrato-agua-v1.pdf
  contractHash: "d91f16c91bb183d52f88a55c3896f4ed32cba22e2d65c12f399576841a47e075",
  bidPolicy: "Póliza 440-77-117210",
  deadline: "2026-11-05T18:00:00-03:00",
  requiredLocalBps: 3000,
  representativeRoleId: "pyme3",
  createdAt: "2026-10-24T08:30:00-03:00",
  closedAt: "2026-11-06T09:12:00-03:00",
  members: [
    member("pyme1", VIAL.name, VIAL.city, 4000, VIAL.local, 8000, "signed", "sign-vial-agua"),
    member("pyme2", PUNA.name, PUNA.city, 2500, PUNA.local, 5000, "signed", "sign-puna-agua"),
    member("pyme3", NOA.name, NOA.city, 3500, NOA.local, 6500, "pending"),
  ],
  events: [
    ev("Consorcio creado en Solana", "2026-10-24T08:30:00-03:00", fakeTx("create-agua"), "create_consortium"),
    ev("Vial Andina SRL firmó y depositó", "2026-10-25T13:44:00-03:00", fakeTx("sign-vial-agua"), "8.000 USDC al Fondo Común"),
    ev("Logística Puna SA firmó y depositó", "2026-10-27T17:05:00-03:00", fakeTx("sign-puna-agua"), "5.000 USDC al Fondo Común"),
    ev("Reembolso ejecutado", "2026-11-06T09:12:00-03:00", fakeTx("refund-agua"), "Venció el plazo · cada socio recuperó el 100% (13.000 USDC)"),
  ],
};

export const MY_CONSORTIA: ConsortiumMock[] = [
  demo,
  combustible,
  campamento,
  olaroz,
  pozuelos,
  agua,
];

export function getConsortium(id: string): ConsortiumMock | undefined {
  return MY_CONSORTIA.find((c) => c.id === id);
}

export function localShareBps(c: ConsortiumMock): number {
  return c.members.filter((m) => m.isLocal).reduce((a, m) => a + m.bps, 0);
}

export function fundRequired(c: ConsortiumMock): number {
  return c.members.reduce((a, m) => a + m.fund, 0);
}

export function fundDeposited(c: ConsortiumMock): number {
  return c.members.filter((m) => m.state === "signed").reduce((a, m) => a + m.fund, 0);
}
