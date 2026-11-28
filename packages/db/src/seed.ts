/**
 * Seed idempotente de la demo (issue #6).
 * Upsert por wallet / CUIT / título. No inserta attestations:
 * todas las empresas quedan en PENDING_VERIFICATION.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

import { createDb } from "./index";
import { buildCuit, isValidCuit } from "./cuit";
import { cuitCommitment } from "./hashing";
import {
  companiesRepo,
  tendersRepo,
  usersRepo,
  type DbOrTx,
} from "./repos";
import type { CompanyCapabilities, TenderRequirements } from "./schema";

/** Pubkeys base58 fijas (32 bytes) si no hay demo-wallets.json. Nunca se guardan claves privadas. */
const FALLBACK_WALLETS = {
  pyme1: "82TXpNgyefNmXZhTu6qwFCSoWi56v1UYVtWjqzsGSdaX",
  pyme2: "82TXpNgyefNmXZhTu6qwFCzR1P2rKbZqvtMUvk7JKzvT",
  pyme3: "82TXpNgyefNmXZhTu6qwFDY2W3zbjBf9MtCE1VMLDNGP",
  pyme4: "82TXpNgyefNmXZhTu6qwFE5dzixM8mkSnt2y6EbN6jcK",
  pyme5: "82TXpNgyefNmXZhTu6qwFEdFVPv6YMqkDssiAyqPz6xF",
  pyme6: "82TXpNgyefNmXZhTu6qwFFArz4sqwww3esiTFj5RsUJB",
  pyme7: "82TXpNgyefNmXZhTu6qwFFiUUjqbMY2M5sZCLUKTkqe7",
  pyme8: "82TXpNgyefNmXZhTu6qwFGG5yQoLm87eWsPwRDZVeCz3",
  pyme9: "82TXpNgyefNmXZhTu6qwFGohU5m6AiCwwsEgVxoXXaKy",
  pyme10: "82TXpNgyefNmXZhTu6qwFCYjHxdJgJk39CcFg1j2J8xP",
  pyme11: "82TXpNgyefNmXZhTu6qwFCYrTMtUbBrQHECCfofE5sro",
  minera: "82TXpNgyefNmXZhTiBM3Cnb6t5qgoYrkk189UeKLxL7q",
  attester: "82TXpNgyefNmXZhSyXxn68VzB97cu1h7aRw6n6tDG1ro",
};

type DemoWallets = { [K in keyof typeof FALLBACK_WALLETS]: string };

type DemoWalletsFile = {
  pyme1: string;
  pyme2: string;
  pyme3: string;
  minera: string;
  attester: string;
};

function loadWallets(): DemoWallets {
  const candidates = [
    resolve(process.cwd(), "scripts/devnet/out/demo-wallets.json"),
    resolve(process.cwd(), "scripts/devnet/demo-wallets.json"),
    resolve(process.cwd(), "../../scripts/devnet/out/demo-wallets.json"),
    resolve(process.cwd(), "../../scripts/devnet/demo-wallets.json"),
  ];
  for (const path of candidates) {
    if (!existsSync(path)) continue;
    const raw = JSON.parse(readFileSync(path, "utf8")) as DemoWalletsFile;
    return {
      ...FALLBACK_WALLETS,
      pyme1: raw.pyme1,
      pyme2: raw.pyme2,
      pyme3: raw.pyme3,
      minera: raw.minera,
      attester: raw.attester,
    };
  }
  return { ...FALLBACK_WALLETS };
}

type CompanySeed = {
  key: keyof DemoWallets;
  legalName: string;
  cuitBase10: string;
  rubro: string;
  isLocalJujuy: boolean;
  capabilities: CompanyCapabilities;
  displayName: string;
};

const COMPANIES: CompanySeed[] = [
  // P0 — 3 jujeñas + 1 de afuera
  {
    key: "pyme1",
    legalName: "Metalúrgica Puna SRL",
    cuitBase10: "3071234500",
    rubro: "metalúrgica",
    isLocalJujuy: true,
    displayName: "Owner Metalúrgica Puna",
    capabilities: {
      fleet: { trucks: 4, machines: 6 },
      certifications: ["ISO 9001", "ISO 45001"],
      experienceYears: 12,
      services: ["montaje electromecánico", "mantenimiento industrial"],
    },
  },
  {
    key: "pyme2",
    legalName: "Logística Quebrada SA",
    cuitBase10: "3071234501",
    rubro: "logística",
    isLocalJujuy: true,
    displayName: "Owner Logística Quebrada",
    capabilities: {
      fleet: { trucks: 18, machines: 2 },
      certifications: ["ISO 9001"],
      experienceYears: 8,
      services: ["transporte de cargas peligrosas", "logística de cal"],
    },
  },
  {
    key: "pyme3",
    legalName: "Vialidad Humahuaca SRL",
    cuitBase10: "3071234502",
    rubro: "vial",
    isLocalJujuy: true,
    displayName: "Owner Vialidad Humahuaca",
    capabilities: {
      fleet: { trucks: 10, machines: 14 },
      certifications: ["ISO 14001", "ISO 45001"],
      experienceYears: 15,
      services: ["movimiento de suelos", "perforación"],
    },
  },
  {
    key: "pyme4",
    legalName: "Ingeniería Andina Salta SA",
    cuitBase10: "3071234503",
    rubro: "ingeniería",
    isLocalJujuy: false,
    displayName: "Owner Ingeniería Andina",
    capabilities: {
      fleet: { trucks: 6, machines: 8 },
      certifications: ["ISO 9001", "ISO 14001"],
      experienceYears: 10,
      services: ["montaje electromecánico", "seguridad e higiene"],
    },
  },
  // 7 adicionales con capabilities variadas (total 11)
  {
    key: "pyme5",
    legalName: "Catering Altura Jujuy SRL",
    cuitBase10: "3071234504",
    rubro: "catering",
    isLocalJujuy: true,
    displayName: "Owner Catering Altura",
    capabilities: {
      fleet: { trucks: 2, machines: 0 },
      certifications: ["ISO 22000"],
      experienceYears: 6,
      services: ["catering de altura"],
    },
  },
  {
    key: "pyme6",
    legalName: "Perforaciones Norte SA",
    cuitBase10: "3071234505",
    rubro: "perforación",
    isLocalJujuy: true,
    displayName: "Owner Perforaciones Norte",
    capabilities: {
      fleet: { trucks: 5, machines: 9 },
      certifications: ["ISO 45001"],
      experienceYears: 11,
      services: ["perforación", "movimiento de suelos"],
    },
  },
  {
    key: "pyme7",
    legalName: "EPP Altiplano SRL",
    cuitBase10: "3071234506",
    rubro: "EPP",
    isLocalJujuy: true,
    displayName: "Owner EPP Altiplano",
    capabilities: {
      fleet: { trucks: 1, machines: 0 },
      certifications: ["ISO 9001"],
      experienceYears: 4,
      services: ["seguridad e higiene"],
    },
  },
  {
    key: "pyme8",
    legalName: "Transporte Peligroso NOA SA",
    cuitBase10: "3071234507",
    rubro: "logística",
    isLocalJujuy: false,
    displayName: "Owner Transporte Peligroso",
    capabilities: {
      fleet: { trucks: 22, machines: 1 },
      certifications: ["ISO 9001", "ISO 14001"],
      experienceYears: 9,
      services: ["transporte de cargas peligrosas"],
    },
  },
  {
    key: "pyme9",
    legalName: "Montajes Electromecánicos Tumbaya SRL",
    cuitBase10: "3071234508",
    rubro: "metalúrgica",
    isLocalJujuy: true,
    displayName: "Owner Montajes Tumbaya",
    capabilities: {
      fleet: { trucks: 3, machines: 11 },
      certifications: ["ISO 9001", "ISO 45001"],
      experienceYears: 14,
      services: ["montaje electromecánico", "mantenimiento industrial"],
    },
  },
  {
    key: "pyme10",
    legalName: "Mantenimiento Industrial Tilcara SA",
    cuitBase10: "3071234509",
    rubro: "mantenimiento",
    isLocalJujuy: true,
    displayName: "Owner Mantenimiento Tilcara",
    capabilities: {
      fleet: { trucks: 2, machines: 5 },
      certifications: ["ISO 9001"],
      experienceYears: 7,
      services: ["mantenimiento industrial"],
    },
  },
  {
    key: "pyme11",
    legalName: "Movimiento de Suelos Calilegua SRL",
    cuitBase10: "3071234510",
    rubro: "vial",
    isLocalJujuy: true,
    displayName: "Owner Movimiento Calilegua",
    capabilities: {
      fleet: { trucks: 12, machines: 16 },
      certifications: ["ISO 14001", "ISO 45001"],
      experienceYears: 13,
      services: ["movimiento de suelos", "perforación"],
    },
  },
];

const TENDER_TITLE =
  "Servicios Integrales de Movimiento de Suelos, Logística de Cal y Mantenimiento Electromecánico — Salar de Olaroz-Cauchari (Jujuy)";

const TENDER_REQUIREMENTS: TenderRequirements = {
  title: TENDER_TITLE,
  miningCompany: "Litio del Norte S.A. (Operadora Minera Jujuy)",
  deadline: "2027-03-31T23:59:59.000Z",
  requiredLocalBps: 3000,
  minFleet: { trucks: 8, machines: 6 },
  requiredCertifications: ["ISO 9001", "ISO 45001"],
  requiredExperienceYears: 5,
  requiredServices: [
    "movimiento de suelos",
    "logística de cal",
    "montaje electromecánico",
    "mantenimiento industrial",
  ],
  bidGuaranteePct: 2.5,
  estimatedAmountUsd: 2_500_000,
};

export async function seedDb(db: DbOrTx = createDb()) {
  const pepper = process.env.CUIT_PEPPER;
  if (!pepper) {
    throw new Error(
      "CUIT_PEPPER no está definida. Configurala en packages/db/.env o en el entorno antes de correr el seed.",
    );
  }

  const wallets = loadWallets();
  const users = usersRepo(db);
  const companies = companiesRepo(db);
  const tenders = tendersRepo(db);

  const attester = await users.upsertByWallet({
    wallet: wallets.attester,
    role: "attester",
    displayName: "Attester Demo",
  });

  const minera = await users.upsertByWallet({
    wallet: wallets.minera,
    role: "user",
    displayName: "Minera Demo",
    isDemoMinera: true,
  });

  let companyCount = 0;
  for (const c of COMPANIES) {
    const cuit = buildCuit(c.cuitBase10);
    if (!isValidCuit(cuit)) {
      throw new Error(`CUIT sintético inválido para ${c.legalName}: ${cuit}`);
    }
    const commitment = await cuitCommitment(pepper, cuit);
    const owner = await users.upsertByWallet({
      wallet: wallets[c.key],
      role: "user",
      displayName: c.displayName,
    });
    const company = await companies.upsertByCuit({
      legalName: c.legalName,
      cuit,
      cuitCommitment: commitment,
      rubro: c.rubro,
      isLocalJujuy: c.isLocalJujuy,
      capabilities: c.capabilities,
      authorityWallet: wallets[c.key],
      status: "PENDING_VERIFICATION",
      consentAt: new Date(),
      createdBy: owner.id,
    });
    await companies.addMember(company.id, owner.id, "owner");
    companyCount += 1;
  }

  const tender = await tenders.upsertByTitle({
    title: TENDER_TITLE,
    miningCompany: "Litio del Norte S.A. (Operadora Minera Jujuy)",
    requirements: TENDER_REQUIREMENTS,
    deadline: new Date(TENDER_REQUIREMENTS.deadline!),
    requiredLocalBps: 3000,
    createdBy: minera.id,
  });

  return {
    attesterId: attester.id,
    mineraId: minera.id,
    companyCount,
    tenderId: tender.id,
  };
}

async function main() {
  // Carga .env local si existe (tsx no lo hace solo).
  try {
    const { readFileSync: read } = await import("node:fs");
    const envPath = resolve(process.cwd(), ".env");
    if (existsSync(envPath)) {
      for (const line of read(envPath, "utf8").split("\n")) {
        const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
        if (m && process.env[m[1]] === undefined) {
          process.env[m[1]] = m[2];
        }
      }
    }
  } catch {
    // ignore
  }

  const result = await seedDb();
  console.log(
    `seed ok: ${result.companyCount} empresas PENDING_VERIFICATION, minera=${result.mineraId}, attester=${result.attesterId}, tender=${result.tenderId}`,
  );
}

const isMain =
  typeof process !== "undefined" &&
  process.argv[1] &&
  (process.argv[1].endsWith("seed.ts") || process.argv[1].endsWith("seed.js"));

if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
