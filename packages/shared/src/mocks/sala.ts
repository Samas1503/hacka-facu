// Datos sintéticos de Licitaciones y la Sala de Armado mientras la API no esté lista.
// Refleja los schemas de shared/api (tenders, companies, consortia/compatibility).
// TODO(api): reemplazar por GET /api/tenders, GET /api/companies y
// GET /api/consortia/:id/compatibility (arquitectura.md §4).

export interface DemoTender {
  id: string;
  title: string;
  miningCompany: string;
  /** ISO con offset; fecha límite de presentación de la oferta. */
  deadline: string;
  /** Cupo local mínimo exigido (bps). Dec. 290/24 → 3000. */
  requiredLocalBps: number;
  minFleet: { trucks: number; machines: number };
  requiredCertifications: string[];
  requiredExperienceYears: number;
  requiredServices: string[];
  /** % de garantía de oferta sobre el monto estimado. */
  bidGuaranteePct: number;
  /** Monto estimado del contrato en USD (dato del pliego, no on-chain). */
  estimatedAmountUsd: number;
  sourceUrl: string | null;
  createdAt: string;
}

export interface DemoCompany {
  id: string;
  /** Vincula la empresa con el selector de rol de la demo (header). */
  roleId?: "pyme1" | "pyme2" | "pyme3";
  legalName: string;
  city: string;
  rubro: string;
  isLocal: boolean;
  verified: boolean;
  /** Vencimiento de la attestation on-chain (KYB). */
  attestationExpiresAt: string;
  capabilities: {
    fleet: { trucks: number; machines: number };
    certifications: string[];
    experienceYears: number;
    services: string[];
  };
}

/* ------------------------------ Pliegos ---------------------------------- */

export const demoTenders: DemoTender[] = [
  {
    id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
    title:
      "Transporte de salmuera, movimiento de suelos y mantenimiento de caminos — Salar de Olaroz",
    miningCompany: "Minera Litio Puna S.A.",
    deadline: "2026-12-15T15:00:00-03:00",
    requiredLocalBps: 3000,
    minFleet: { trucks: 12, machines: 6 },
    requiredCertifications: ["ISO 9001", "ISO 14001", "ISO 45001"],
    requiredExperienceYears: 5,
    requiredServices: [
      "Transporte de salmuera",
      "Movimiento de suelos",
      "Mantenimiento de caminos",
    ],
    bidGuaranteePct: 1,
    estimatedAmountUsd: 2_400_000,
    sourceUrl: "https://compras.litiopuna.example/pliegos/2026-114",
    createdAt: "2026-11-20T10:00:00-03:00",
  },
  {
    id: "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1",
    title: "Mantenimiento de planta concentradora y servicios generales — Mina Aguilar",
    miningCompany: "Minera Aguilar S.A.",
    deadline: "2027-01-20T18:00:00-03:00",
    requiredLocalBps: 3000,
    minFleet: { trucks: 4, machines: 2 },
    requiredCertifications: ["ISO 9001", "ART"],
    requiredExperienceYears: 3,
    requiredServices: ["Mantenimiento industrial", "Servicios generales"],
    bidGuaranteePct: 3,
    estimatedAmountUsd: 850_000,
    sourceUrl: null,
    createdAt: "2026-11-18T09:30:00-03:00",
  },
  {
    id: "b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2",
    title: "Transporte de personal al campamento Susques — turnos rotativos",
    miningCompany: "Sales de Jujuy S.A.",
    deadline: "2026-12-05T12:00:00-03:00",
    requiredLocalBps: 3000,
    minFleet: { trucks: 8, machines: 0 },
    requiredCertifications: ["ISO 9001"],
    requiredExperienceYears: 2,
    requiredServices: ["Transporte de personal"],
    bidGuaranteePct: 2,
    estimatedAmountUsd: 420_000,
    sourceUrl: "https://licitaciones.salesdejujuy.example/2026/transporte-personal",
    createdAt: "2026-11-10T14:00:00-03:00",
  },
];

/** Pliego que devuelve la extracción simulada al "cargar pliego" nuevo. */
export const extractedTenderTemplate: Omit<DemoTender, "id" | "createdAt" | "sourceUrl"> = {
  title:
    "Servicio integral de mantenimiento de caminos mineros y transporte de cargas — Proyecto Caucharí",
  miningCompany: "Minera Exar S.A.",
  deadline: "2027-02-10T15:00:00-03:00",
  requiredLocalBps: 3000,
  minFleet: { trucks: 10, machines: 4 },
  requiredCertifications: ["ISO 9001", "ISO 14001"],
  requiredExperienceYears: 4,
  requiredServices: [
    "Mantenimiento de caminos",
    "Transporte de cargas generales",
  ],
  bidGuaranteePct: 1,
  estimatedAmountUsd: 1_600_000,
};

/* ---------------------------- Directorio ---------------------------------- */

export const demoDirectory: DemoCompany[] = [
  {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    roleId: "pyme1",
    legalName: "Vial Andina SRL",
    city: "Córdoba",
    rubro: "vialidad",
    isLocal: false,
    verified: true,
    attestationExpiresAt: "2027-06-30T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 14, machines: 4 },
      certifications: ["ISO 9001", "ISO 14001"],
      experienceYears: 12,
      services: [
        "Mantenimiento de caminos",
        "Movimiento de suelos",
        "Transporte de cargas generales",
      ],
    },
  },
  {
    id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    roleId: "pyme2",
    legalName: "Logística Puna SA",
    city: "San Salvador de Jujuy",
    rubro: "logística",
    isLocal: true,
    verified: true,
    attestationExpiresAt: "2027-03-15T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 8, machines: 3 },
      certifications: ["ISO 9001", "ISO 45001"],
      experienceYears: 9,
      services: ["Transporte de salmuera", "Transporte de personal"],
    },
  },
  {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    roleId: "pyme3",
    legalName: "SegurNOA SRL",
    city: "Salta",
    rubro: "seguridad industrial",
    isLocal: false,
    verified: true,
    attestationExpiresAt: "2027-01-10T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 2, machines: 1 },
      certifications: ["ART", "HSE"],
      experienceYears: 6,
      services: ["Seguridad industrial", "Monitoreo HSE"],
    },
  },
  {
    id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    legalName: "Metalúrgica Puna SA",
    city: "San Salvador de Jujuy",
    rubro: "metalúrgica",
    isLocal: true,
    verified: true,
    attestationExpiresAt: "2027-04-01T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 1, machines: 6 },
      certifications: ["ISO 14001", "IRAM 3834"],
      experienceYears: 15,
      services: ["Fabricación de estructuras", "Soldadura especializada"],
    },
  },
  {
    id: "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1",
    legalName: "Servicios Mineros Jujeños SA",
    city: "San Salvador de Jujuy",
    rubro: "servicios mineros",
    isLocal: true,
    verified: true,
    // Vence antes del deadline del pliego demo → dispara la alerta de vigencia.
    attestationExpiresAt: "2026-12-10T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 4, machines: 3 },
      certifications: ["ART", "ISO 45001"],
      experienceYears: 10,
      services: ["Mantenimiento industrial", "Perforación"],
    },
  },
  {
    id: "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2",
    legalName: "Logística Córdoba Sur SA",
    city: "Córdoba",
    rubro: "logística",
    isLocal: false,
    verified: true,
    attestationExpiresAt: "2027-02-01T00:00:00-03:00",
    capabilities: {
      fleet: { trucks: 30, machines: 0 },
      certifications: ["ISO 9001"],
      experienceYears: 20,
      services: ["Transporte de larga distancia"],
    },
  },
  {
    id: "c3c3c3c3-c3c3-4c3c-8c3c-c3c3c3c3c3c3",
    legalName: "Andes Catering SRL",
    city: "San Salvador de Jujuy",
    rubro: "catering y campamentos",
    isLocal: true,
    // Pendiente de verificación → dispara la alerta "socio no verificado".
    verified: false,
    attestationExpiresAt: "",
    capabilities: {
      fleet: { trucks: 3, machines: 0 },
      certifications: [],
      experienceYears: 7,
      services: ["Catering", "Servicios de campamento"],
    },
  },
];

/* --------------------- Persistencia local (demo) --------------------------- */

const STORE_KEY = "sala.tenders";
const EMPTY_TENDERS: DemoTender[] = [];

// Cache del último parseo: mantiene el snapshot estable para useSyncExternalStore.
let cachedRaw: string | null | undefined;
let cachedTenders: DemoTender[] = EMPTY_TENDERS;
const listeners = new Set<() => void>();

function readStore(): DemoTender[] {
  if (typeof window === "undefined") return EMPTY_TENDERS;
  const raw = sessionStorage.getItem(STORE_KEY);
  if (raw === cachedRaw) return cachedTenders;
  cachedRaw = raw;
  try {
    cachedTenders = raw ? (JSON.parse(raw) as DemoTender[]) : EMPTY_TENDERS;
  } catch {
    cachedTenders = EMPTY_TENDERS;
  }
  return cachedTenders;
}

/** Suscripción para useSyncExternalStore (los pliegos cargados viven en sessionStorage). */
export function subscribeStoredTenders(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Pliegos cargados por URL/PDF en esta sesión (snapshot estable). */
export function storedTenders(): DemoTender[] {
  return readStore();
}

export function serverTenders(): DemoTender[] {
  return EMPTY_TENDERS;
}

export function saveStoredTender(t: DemoTender) {
  try {
    const next = [t, ...readStore()];
    sessionStorage.setItem(STORE_KEY, JSON.stringify(next));
    cachedRaw = sessionStorage.getItem(STORE_KEY);
    cachedTenders = next;
    listeners.forEach((l) => l());
  } catch {
    // storage no disponible: la demo sigue sin persistir
  }
}

export function findTender(
  id: string,
  stored: DemoTender[] = EMPTY_TENDERS,
): DemoTender | undefined {
  return [...stored, ...demoTenders].find((t) => t.id === id);
}

export const DEFAULT_TENDER = demoTenders[0];

/* -------------------------- Compatibilidad -------------------------------- */

export interface RequirementCheck {
  id: string;
  label: string;
  detail: string;
  ok: boolean;
}

export interface SalaAlert {
  id: string;
  severity: "bad" | "warn";
  text: string;
}

export function evaluateRequirements(
  members: { company: DemoCompany }[],
  tender: DemoTender,
): RequirementCheck[] {
  const companies = members.map((m) => m.company);
  const trucks = companies.reduce(
    (a, c) => a + (c.capabilities.fleet?.trucks ?? 0),
    0,
  );
  const machines = companies.reduce(
    (a, c) => a + (c.capabilities.fleet?.machines ?? 0),
    0,
  );
  const certs = new Set(companies.flatMap((c) => c.capabilities.certifications));
  const services = new Set(companies.flatMap((c) => c.capabilities.services));
  const maxExp = Math.max(
    0,
    ...companies.map((c) => c.capabilities.experienceYears),
  );

  const missingCerts = tender.requiredCertifications.filter(
    (c) => !certs.has(c),
  );
  const missingServices = tender.requiredServices.filter(
    (s) => !services.has(s),
  );

  return [
    {
      id: "trucks",
      label: "Camiones",
      detail: `${trucks} de ${tender.minFleet.trucks} exigidos`,
      ok: trucks >= tender.minFleet.trucks,
    },
    {
      id: "machines",
      label: "Máquinas viales",
      detail: `${machines} de ${tender.minFleet.machines} exigidas`,
      ok: machines >= tender.minFleet.machines,
    },
    {
      id: "certs",
      label: "Certificaciones",
      detail:
        missingCerts.length === 0
          ? tender.requiredCertifications.join(" · ")
          : `Falta ${missingCerts.join(" · ")}`,
      ok: missingCerts.length === 0,
    },
    {
      id: "exp",
      label: "Experiencia",
      detail: `${maxExp} años de ${tender.requiredExperienceYears} exigidos`,
      ok: maxExp >= tender.requiredExperienceYears,
    },
    {
      id: "services",
      label: "Servicios",
      detail:
        missingServices.length === 0
          ? `${tender.requiredServices.length} cubiertos`
          : `Falta ${missingServices.join(" · ")}`,
      ok: missingServices.length === 0,
    },
  ];
}

export function evaluateAlerts(
  members: { company: DemoCompany }[],
  tender: DemoTender,
): SalaAlert[] {
  const alerts: SalaAlert[] = [];
  const deadline = new Date(tender.deadline).getTime();
  for (const m of members) {
    const c = m.company;
    if (!c.verified) {
      alerts.push({
        id: `unverified-${c.id}`,
        severity: "bad",
        text: `${c.legalName} todavía no está verificada por la plataforma.`,
      });
      continue;
    }
    const exp = new Date(c.attestationExpiresAt).getTime();
    if (exp <= deadline) {
      alerts.push({
        id: `attestation-${c.id}`,
        severity: "warn",
        text: `La attestation de ${c.legalName} vence antes del deadline del pliego.`,
      });
    }
  }
  return alerts;
}

/* ------------------------------ Contrato ---------------------------------- */

export interface ContractSection {
  id: string;
  title: string;
  /** "template" = cláusula fija de la plantilla legal; "ai" = redactada por IA. */
  source: "template" | "ai";
  body: string;
}

export interface ContractInput {
  consortiumName: string;
  tender: DemoTender;
  members: { company: DemoCompany; bps: number; fund: number }[];
  representativeId: string;
  signDeadline: string;
  bidGuaranteePolicy: string;
  /** Reserva para gastos comunes (bps). */
  reserveBps: number;
  fundTotal: number;
}

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

const fmtUsdc = (n: number) =>
  `${new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(n)} USDC`;

/** Texto completo del contrato (sobre este string se calcula el SHA-256). */
export function buildContractText(input: ContractInput): string {
  return buildContractSections(input)
    .map((s) => `${s.title}\n\n${s.body}`)
    .join("\n\n");
}

/** Cláusulas del contrato UTE: las fijas salen de la plantilla legal y la IA completa el resto. */
export function buildContractSections(input: ContractInput): ContractSection[] {
  const { tender, members } = input;
  const representative =
    members.find((m) => m.company.id === input.representativeId)?.company ??
    members[0]?.company;
  const sociosList = members
    .map(
      (m) =>
        `• ${m.company.legalName} (${m.company.city}) — ${(m.bps / 100).toLocaleString("es-AR")}% — aporte ${fmtUsdc(m.fund)}`,
    )
    .join("\n");
  const reservePct = input.reserveBps / 100;

  return [
    {
      id: "denominacion",
      title: "Primera · Denominación y partes",
      source: "template",
      body: `Entre ${members.map((m) => m.company.legalName).join(", ")} (los "Socios") se celebra el presente contrato de Unión Transitoria "${input.consortiumName}", conforme a los artículos 1463 a 1469 del Código Civil y Comercial de la Nación. La UT no constituye persona jurídica distinta de los Socios (art. 1463).`,
    },
    {
      id: "objeto",
      title: "Segunda · Objeto",
      source: "ai",
      body: `La UT se constituye para presentarse y, en su caso, ejecutar la licitación "${tender.title}" convocada por ${tender.miningCompany} (la "Comitente"), abarcando ${tender.requiredServices.join(", ").toLowerCase()}. Los Socios no podrán realizar por cuenta de la UT actividades ajenas a este objeto (art. 1464 inc. a).`,
    },
    {
      id: "plazo",
      title: "Tercera · Duración y presentación de la oferta",
      source: "ai",
      body: `La oferta se presentará antes del ${fmtDate(tender.deadline)}. La UT durará hasta la recepción definitiva de la obra, incluidos los plazos de garantía (art. 1464 inc. c). Si la licitación no se adjudica a la UT, el contrato queda extinguido de pleno derecho.`,
    },
    {
      id: "domicilio",
      title: "Cuarta · Domicilio especial",
      source: "ai",
      body: `Los Socios constituyen domicilio especial a todos los efectos del contrato en la ciudad de San Salvador de Jujuy, Provincia de Jujuy (art. 1464 inc. d).`,
    },
    {
      id: "fondo",
      title: "Quinta · Fondo común operativo",
      source: "template",
      body: `Se constituye un fondo común operativo integrado en USDC (art. 1464 inc. f):\n${sociosList}\n\nTotal del fondo común: ${fmtUsdc(input.fundTotal)}. Los aportes se depositan en la cuenta de custodia (escrow) on-chain de la UT; ningún Socio puede disponer individualmente de los fondos.`,
    },
    {
      id: "participacion",
      title: "Sexta · Participación de los Socios",
      source: "template",
      body: `Los Socios participan en los resultados, gastos y obligaciones en las proporciones de la cláusula Quinta, cuya suma es 100% (10.000 bps), conforme a los art. 1464 incs. g y h.`,
    },
    {
      id: "representante",
      title: "Séptima · Representante",
      source: "template",
      body: `Se designa representante de la UT a ${representative ? representative.legalName : "—"} (art. 1465), con facultades para presentar la oferta y suscribir el contrato con la Comitente. La designación no es revocable sin causa salvo decisión unánime. La firma de los Socios debe constar antes del ${fmtDate(input.signDeadline)}.`,
    },
    {
      id: "obligaciones",
      title: "Octava · Obligaciones de los Socios",
      source: "ai",
      body: `Cada Socio aporta su flota, certificaciones y personal según la matriz de capacidades del pliego: ${tender.minFleet.trucks} camiones y ${tender.minFleet.machines} máquinas como mínimo, ${tender.requiredCertifications.join(", ")} vigentes y ${tender.requiredExperienceYears} años de experiencia acreditable.`,
    },
    {
      id: "garantia",
      title: "Novena · Garantía de oferta",
      source: "template",
      body: `Los Socios constituyen garantía de mantenimiento de oferta por el ${tender.bidGuaranteePct}% del monto ofertado, acreditada con la póliza N.º ${input.bidGuaranteePolicy}. Cada Socio responde en proporción a su participación, sin perjuicio de la solidaridad que el pliego exija frente a la Comitente.`,
    },
    {
      id: "escrow",
      title: "Décima · Mandato financiero: escrow y reparto",
      source: "template",
      body: `El fondo común y los cobros de la Comitente se administran mediante un programa de custodia (escrow) en Solana, asociado a este contrato por el hash SHA-256 de su versión aprobada. Cada cobro se distribuye automáticamente entre las wallets de los Socios en las proporciones de la cláusula Quinta, previa deducción del ${reservePct}% de reserva para gastos comunes pagaderos solo a los destinatarios autorizados.`,
    },
    {
      id: "disolucion",
      title: "Undécima · Exclusión y disolución",
      source: "template",
      body: `Son causales de exclusión el incumplimiento grave, la falta de integración del aporte al fondo común y la revocación de la attestation de verificación. La UT se disuelve por cumplimiento del objeto, vencimiento del plazo, no adjudicación o decisión unánime (art. 1468).`,
    },
    {
      id: "jurisdiccion",
      title: "Duodécima · Decisiones y jurisdicción",
      source: "template",
      body: `Las decisiones se adoptan por mayoría absoluta de participaciones; modificar este contrato requiere unanimidad (art. 1466). Los Socios se someten a la jurisdicción de los Tribunales Ordinarios de la Provincia de Jujuy.`,
    },
  ];
}
