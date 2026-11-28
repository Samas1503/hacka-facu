/**
 * Datos y copy de la landing "Cubos" (prototipo). Todo es mock, inventado y verosímil.
 * Fuente: docs/landing-brief.md. Sin `Math.random`: todo sale de un PRNG con semilla,
 * así servidor y cliente (y cada recarga) ven exactamente los mismos cubos.
 */
import {
  MAX_MEMBERS,
  REQUIRED_LOCAL_BPS,
  type CompanyStatus,
  type DocType,
} from "@hacka/db/enums";

export { MAX_MEMBERS, REQUIRED_LOCAL_BPS };
export type { CompanyStatus, DocType };

// ───────────────────────────── PRNG ─────────────────────────────

/** mulberry32: PRNG determinista. `const rnd = seededRandom(42); rnd() // 0..1` */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semilla base de todo el layout. Cambiarla reordena todos los cubos. */
export const LAYOUT_SEED = 290_2024;

// ───────────────────────────── Tipos ─────────────────────────────

export type Provincia = "Jujuy" | "Salta" | "Catamarca";

export type RubroKey =
  | "transporte"
  | "perforacion"
  | "catering"
  | "electricidad"
  | "metalmecanica"
  | "laboratorio"
  | "hse"
  | "logistica"
  | "campamento"
  | "combustible"
  | "agua"
  | "obraCivil"
  | "telecom"
  | "salud"
  | "residuos"
  | "izaje";

/** Clave de ícono. Hoy coincide 1:1 con el rubro; el mapa a lucide vive en `icons.tsx`. */
export type IconKey = RubroKey;

export const RUBRO_LABEL: Record<RubroKey, string> = {
  transporte: "Transporte",
  perforacion: "Perforación",
  catering: "Catering",
  electricidad: "Electricidad",
  metalmecanica: "Metalmecánica",
  laboratorio: "Análisis químico",
  hse: "EPP / HSE",
  logistica: "Logística",
  campamento: "Campamentos",
  combustible: "Combustible",
  agua: "Tratamiento de agua",
  obraCivil: "Obra civil",
  telecom: "Telecomunicaciones",
  salud: "Servicio médico",
  residuos: "Gestión de residuos",
  izaje: "Izaje",
};

export type DocState = "ok" | "pending" | "expired";

export interface CompanyDoc {
  type: DocType;
  /** Etiqueta legible, p. ej. "Libre deuda AFIP". */
  label: string;
  state: DocState;
}

export const DOC_LABEL: Record<DocType, string> = {
  AFIP_LIBRE_DEUDA: "Libre deuda AFIP",
  ART: "Cobertura de ART",
  REG_290: "Registro de proveedores (Dec. 290)",
  ISO: "Certificación ISO",
  ESTATUTO: "Estatuto social",
  SEGURO: "Seguro de responsabilidad civil",
  FLOTA: "Habilitación de flota",
  OTRO: "Otra documentación",
};

/** Etiquetas cortas para pegar en una cara del cubo o en un chip. */
export const DOC_SHORT_LABEL: Record<DocType, string> = {
  AFIP_LIBRE_DEUDA: "AFIP",
  ART: "ART",
  REG_290: "Reg. 290",
  ISO: "ISO",
  ESTATUTO: "Estatuto",
  SEGURO: "Seguro",
  FLOTA: "Flota",
  OTRO: "Otro",
};

export interface CompanyLayout {
  /** Posición estable 0..59 (orden mezclado, no el del array). */
  slot: number;
  /** Columna 0..GRID.cols-1 y fila 0..GRID.rows-1 derivadas de `slot`. */
  col: number;
  row: number;
  /** Cuatro números 0..1 independientes y estables: usalos para jitter, altura, fase, giro. */
  u: number;
  v: number;
  w: number;
  t: number;
}

export interface Company {
  id: string;
  name: string;
  rubro: RubroKey;
  rubroLabel: string;
  icon: IconKey;
  localidad: string;
  provincia: Provincia;
  /** Origen Jujuy: suma al cupo de integración local (marcador ocre). */
  isLocal: boolean;
  status: CompanyStatus;
  docs: CompanyDoc[];
  /** SHA-256 falso (64 hex). `null` si nunca tuvo atestación (UNCLAIMED / PENDING_VERIFICATION). */
  attestationHash: string | null;
  /** CUIT enmascarado, p. ej. "30-71••••08-4". */
  cuit: string;
  /** true = una de las PyMEs "con nombre" del brief (ficha más rica); false = generada. */
  featured: boolean;
  /** true = entra en el subconjunto mobile (~20 cubos). */
  mobile: boolean;
  layout: CompanyLayout;
}

// ───────────────────────────── Empresas ─────────────────────────────

export const GRID = { cols: 10, rows: 6 } as const;
export const COMPANY_COUNT = GRID.cols * GRID.rows; // 60
export const MOBILE_COMPANY_COUNT = 20;

type Named = Pick<Company, "id" | "name" | "rubro" | "localidad" | "provincia" | "status">;

const NAMED: Named[] = [
  { id: "transportes-puna", name: "Transportes Puna SRL", rubro: "transporte", localidad: "Susques", provincia: "Jujuy", status: "VERIFIED" },
  { id: "perforaciones-del-salar", name: "Perforaciones del Salar SA", rubro: "perforacion", localidad: "Purmamarca", provincia: "Jujuy", status: "PENDING_VERIFICATION" },
  { id: "catering-altiplano", name: "Catering Altiplano", rubro: "catering", localidad: "Abra Pampa", provincia: "Jujuy", status: "VERIFIED" },
  { id: "electro-andina", name: "Electro Andina SRL", rubro: "electricidad", localidad: "Palpalá", provincia: "Jujuy", status: "VERIFIED" },
  { id: "metalurgica-yala", name: "Metalúrgica Yala", rubro: "metalmecanica", localidad: "Yala", provincia: "Jujuy", status: "VERIFIED" },
  { id: "laboratorio-quebrada", name: "Laboratorio Quebrada", rubro: "laboratorio", localidad: "Tilcara", provincia: "Jujuy", status: "PENDING_VERIFICATION" },
  { id: "seguridad-minera-noa", name: "Seguridad Minera NOA", rubro: "hse", localidad: "San Salvador de Jujuy", provincia: "Jujuy", status: "VERIFIED" },
  { id: "logistica-cauchari", name: "Logística Cauchari", rubro: "logistica", localidad: "Olaroz", provincia: "Jujuy", status: "VERIFIED" },
  { id: "campamentos-los-cobres", name: "Campamentos Los Cobres SA", rubro: "campamento", localidad: "San Antonio de los Cobres", provincia: "Salta", status: "VERIFIED" },
  { id: "hys-ambato", name: "Higiene y Seguridad Ambato SRL", rubro: "hse", localidad: "San Fernando del Valle de Catamarca", provincia: "Catamarca", status: "VERIFIED" },
  { id: "aguas-hombre-muerto", name: "Aguas del Hombre Muerto SRL", rubro: "agua", localidad: "Antofagasta de la Sierra", provincia: "Catamarca", status: "VERIFIED" },
  { id: "combustibles-guemes", name: "Combustibles Güemes SA", rubro: "combustible", localidad: "General Güemes", provincia: "Salta", status: "PENDING_VERIFICATION" },
  { id: "montajes-tolar", name: "Montajes Tolar SRL", rubro: "obraCivil", localidad: "Tolar Grande", provincia: "Salta", status: "REVOKED" },
  { id: "izajes-fiambala", name: "Izajes Fiambalá", rubro: "izaje", localidad: "Fiambalá", provincia: "Catamarca", status: "EXPIRED" },
  { id: "telecom-puna-sur", name: "Telecom Puna Sur", rubro: "telecom", localidad: "Salta Capital", provincia: "Salta", status: "UNCLAIMED" },
  { id: "sanidad-andina", name: "Sanidad Andina", rubro: "salud", localidad: "Belén", provincia: "Catamarca", status: "PENDING_VERIFICATION" },
];

const LOCALIDADES: Record<Provincia, string[]> = {
  Jujuy: ["Susques", "Humahuaca", "La Quiaca", "Perico", "El Aguilar", "Tumbaya", "Coranzulí", "Catua", "Palpalá", "Abra Pampa", "San Salvador de Jujuy", "Tilcara"],
  Salta: ["San Antonio de los Cobres", "Salta Capital", "Tolar Grande", "Campo Quijano", "Rosario de Lerma", "General Güemes", "Olacapato", "Salar de Pocitos"],
  Catamarca: ["Antofagasta de la Sierra", "Fiambalá", "Belén", "Tinogasta", "Andalgalá", "Santa María", "El Peñón", "San Fernando del Valle de Catamarca"],
};

const NAME_HEAD: Record<RubroKey, string[]> = {
  transporte: ["Transportes", "Fletes", "Cargas"],
  perforacion: ["Perforaciones", "Sondeos", "Pozos"],
  catering: ["Catering", "Viandas", "Cocina"],
  electricidad: ["Electro", "Montajes Eléctricos", "Tableros"],
  metalmecanica: ["Metalúrgica", "Tornería", "Soldaduras"],
  laboratorio: ["Laboratorio", "Ensayos", "Análisis"],
  hse: ["Seguridad Industrial", "EPP", "Higiene y Seguridad"],
  logistica: ["Logística", "Depósitos", "Abastecimiento"],
  campamento: ["Campamentos", "Módulos Habitacionales", "Hotelería Minera"],
  combustible: ["Combustibles", "Lubricantes", "Energía"],
  agua: ["Aguas", "Tratamiento de Aguas", "Hidro"],
  obraCivil: ["Constructora", "Movimiento de Suelos", "Obras"],
  telecom: ["Telecom", "Enlaces", "Conectividad"],
  salud: ["Emergencias", "Sanidad", "Servicio Médico"],
  residuos: ["Ambiental", "Residuos", "Reciclados"],
  izaje: ["Izajes", "Grúas", "Montajes"],
};

const NAME_TAIL = [
  "Zapaleri", "Tuzgle", "Chañi", "Los Cardones", "Salinas Grandes", "La Vicuña", "Coquena", "El Cóndor",
  "Ojo de Mar", "Lipán", "Hornocal", "Pastos Grandes", "Arizaro", "Galán", "Incahuasi", "del Norte",
  "La Puna", "Rincón", "Llullaillaco", "Jama", "Sico", "Ratones", "Diablillos", "Quevar", "El Toro",
  "Guayatayoc", "Tres Quebradas", "Pirquitas", "Calchaquí", "del Oeste",
];

const NAME_SUFFIX = ["SRL", "SA", "SAS", "", "SRL", "Hnos."];

const RUBROS = Object.keys(RUBRO_LABEL) as RubroKey[];

const DOCS_BY_RUBRO: Partial<Record<RubroKey, DocType[]>> = {
  transporte: ["FLOTA"],
  logistica: ["FLOTA"],
  izaje: ["FLOTA"],
  laboratorio: ["ISO"],
  agua: ["ISO"],
  hse: ["ISO"],
  metalmecanica: ["ISO"],
  campamento: ["ISO"],
  catering: ["ISO"],
};

const BASE_DOCS: DocType[] = ["AFIP_LIBRE_DEUDA", "ART", "REG_290", "SEGURO", "ESTATUTO"];

function hex64(rnd: () => number): string {
  let s = "";
  for (let i = 0; i < 64; i++) s += Math.floor(rnd() * 16).toString(16);
  return s;
}

function maskedCuit(rnd: () => number): string {
  const prefix = rnd() < 0.8 ? "30" : "33";
  const a = 50 + Math.floor(rnd() * 22);
  const b = String(Math.floor(rnd() * 100)).padStart(2, "0");
  const dv = Math.floor(rnd() * 10);
  return `${prefix}-${a}••••${b}-${dv}`;
}

function buildDocs(rubro: RubroKey, status: CompanyStatus, rnd: () => number): CompanyDoc[] {
  const types = [...BASE_DOCS, ...(DOCS_BY_RUBRO[rubro] ?? [])];
  const okCount =
    status === "PENDING_VERIFICATION" ? 1 + Math.floor(rnd() * (types.length - 2)) : types.length;
  return types.map((type, i) => {
    let state: DocState = "ok";
    if (status === "UNCLAIMED") state = "pending";
    else if (status === "PENDING_VERIFICATION") state = i < okCount ? "ok" : "pending";
    else if (status === "EXPIRED" && (type === "ART" || type === "SEGURO")) state = "expired";
    else if (status === "REVOKED" && type === "AFIP_LIBRE_DEUDA") state = "expired";
    else if (status === "REJECTED" && i > 1) state = "pending";
    return { type, label: DOC_LABEL[type], state };
  });
}

function buildCompanies(): Company[] {
  const rnd = seededRandom(LAYOUT_SEED);

  // 1) Identidad: 16 con nombre + 44 generadas.
  const base: (Named & { featured: boolean })[] = NAMED.map((n) => ({ ...n, featured: true }));
  const used = new Set<string>(); // por "cabeza + cola", sin sufijo: evita "X SRL" y "X Hnos."
  const generatedCount = COMPANY_COUNT - base.length;
  // 3 verificadas, 14 en verificación, el resto sin reclamar.
  const statuses: CompanyStatus[] = Array.from({ length: generatedCount }, (_, i) =>
    i < 3 ? "VERIFIED" : i < 17 ? "PENDING_VERIFICATION" : "UNCLAIMED",
  );
  for (let i = 0; i < generatedCount; i++) {
    const r = rnd();
    const provincia: Provincia = r < 0.5 ? "Jujuy" : r < 0.8 ? "Salta" : "Catamarca";
    const rubro = RUBROS[Math.floor(rnd() * RUBROS.length)];
    const locs = LOCALIDADES[provincia];
    const localidad = locs[Math.floor(rnd() * locs.length)];
    let name = "";
    let stem = "";
    do {
      const head = NAME_HEAD[rubro][Math.floor(rnd() * NAME_HEAD[rubro].length)];
      const tail = NAME_TAIL[Math.floor(rnd() * NAME_TAIL.length)];
      const suffix = NAME_SUFFIX[Math.floor(rnd() * NAME_SUFFIX.length)];
      stem = `${head} ${tail}`;
      name = `${stem}${suffix ? ` ${suffix}` : ""}`;
    } while (used.has(stem));
    used.add(stem);
    // Mezcla estable de estados (Fisher–Yates parcial).
    const j = i + Math.floor(rnd() * (generatedCount - i));
    [statuses[i], statuses[j]] = [statuses[j], statuses[i]];
    base.push({ id: `pyme-${String(i + 1).padStart(2, "0")}`, name, rubro, localidad, provincia, status: statuses[i], featured: false });
  }

  // 2) Slots de grilla mezclados (para que las con nombre no queden en fila).
  const slots = Array.from({ length: COMPANY_COUNT }, (_, i) => i);
  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }

  // 3) Subconjunto mobile: todas las con nombre + las primeras generadas hasta llegar a 20.
  return base.map((b, i) => {
    const slot = slots[i];
    const hasAttestation = b.status === "VERIFIED" || b.status === "REVOKED" || b.status === "EXPIRED";
    const hash = hex64(rnd); // se consume siempre para que el stream no dependa del estado
    return {
      ...b,
      rubroLabel: RUBRO_LABEL[b.rubro],
      icon: b.rubro,
      isLocal: b.provincia === "Jujuy",
      docs: buildDocs(b.rubro, b.status, rnd),
      attestationHash: hasAttestation ? hash : null,
      cuit: maskedCuit(rnd),
      mobile: i < MOBILE_COMPANY_COUNT,
      layout: {
        slot,
        col: slot % GRID.cols,
        row: Math.floor(slot / GRID.cols),
        u: rnd(),
        v: rnd(),
        w: rnd(),
        t: rnd(),
      },
    };
  });
}

/** Las 60 PyMEs. Orden estable: primero las 16 con nombre, después las generadas. */
export const COMPANIES: readonly Company[] = buildCompanies();

/** Subconjunto mobile (20): las 16 con nombre + 4 generadas. Incluye a toda la UTE demo. */
export const COMPANIES_MOBILE: readonly Company[] = COMPANIES.filter((c) => c.mobile);

export const COMPANY_BY_ID: Readonly<Record<string, Company>> = Object.fromEntries(
  COMPANIES.map((c) => [c.id, c]),
);

export function getCompany(id: string): Company | undefined {
  return COMPANY_BY_ID[id];
}

/** "a3f9…c21e" */
export function shortHash(hash: string, head = 6, tail = 4): string {
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}

/** 186400 → "186.400" (es-AR, sin depender de Intl para no diferir entre server y cliente). */
export function formatNumber(n: number): string {
  return Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatUsdc(n: number): string {
  return `${formatNumber(n)} USDC`;
}

/** 5800 → "58 %" */
export function formatBps(bps: number): string {
  const pct = bps / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1).replace(".", ",")} %`;
}

// ───────────────────────────── Estados (semántica del brief) ─────────────────────────────

export interface StatusMeta {
  label: string;
  /** Una frase para la ficha. */
  description: string;
  /** Cómo se ve el cubo (guía para las escenas). */
  visual: string;
  tone: "neutral" | "pending" | "ok" | "danger";
}

export const STATUS_META: Record<CompanyStatus, StatusMeta> = {
  UNCLAIMED: {
    label: "Sin reclamar",
    description: "Figura en el padrón de proveedores, pero todavía nadie reclamó su Pasaporte PyME.",
    visual: "Wireframe / hueco, gris",
    tone: "neutral",
  },
  PENDING_VERIFICATION: {
    label: "En verificación",
    description: "Cargó su legajo. Un verificador está revisando los documentos.",
    visual: "Semitransparente, pulso lento",
    tone: "pending",
  },
  VERIFIED: {
    label: "Verificada",
    description: "Documentación vigente y atestada. Puede integrar una UTE.",
    visual: "Sólido, borde cian que brilla, mini-sello en una cara",
    tone: "ok",
  },
  REJECTED: {
    label: "Rechazada",
    description: "El legajo no pasó la revisión. Tiene que corregirlo y volver a presentarlo.",
    visual: "Opaco apagado, se separa del grupo",
    tone: "danger",
  },
  REVOKED: {
    label: "Revocada",
    description: "Se revocó su atestación. No puede firmar hasta regularizar su situación.",
    visual: "Opaco apagado, se separa del grupo",
    tone: "danger",
  },
  EXPIRED: {
    label: "Vencida",
    description: "Se le venció un documento. Tiene que renovarlo para volver a estar habilitada.",
    visual: "Opaco apagado, se separa del grupo",
    tone: "danger",
  },
};

// ───────────────────────────── Paso 1: Pasaporte (cubo que se verifica) ─────────────────────────────

/**
 * El cubo protagonista del paso 1. En los datos está PENDING_VERIFICATION; la escena lo lleva
 * a VERIFIED mientras sus caras se llenan con `docs` en este orden.
 */
export const PASSPORT_DEMO = {
  companyId: "perforaciones-del-salar",
  docs: ["AFIP_LIBRE_DEUDA", "ART", "REG_290", "SEGURO", "ESTATUTO"] as DocType[],
  /** Hash que "aparece" al quedar verificada. */
  attestationHash: "9c41f0a7d2b86e35c7a1094fb3d6e8527f0c4a19b5e2d7386a0f9c1e4b7d25a3",
} as const;

// ───────────────────────────── Pasos 2–4: la UTE demo ─────────────────────────────

export interface UteMember {
  companyId: string;
  /** Participación en puntos básicos (3000 = 30 %). Suman 10000. */
  shareBps: number;
  /** Porcentaje entero, por comodidad (30). */
  sharePct: number;
  role: string;
  isLocal: boolean;
  /** Aporte al fondo común en escrow (USDC). */
  escrowUsdc: number;
  /** Lo que recibe del pago entrante de ejemplo (USDC). */
  payoutUsdc: number;
  /** Integración local acumulada (bps) cuando este socio ya encajó, en el orden del array. */
  localBpsAfter: number;
}

const UTE_ESCROW_USDC = 48_000;
const UTE_PAYMENT_USDC = 186_400;

/** Orden = orden en que encajan. El cupo local cruza el 30 % al entrar el 4.º socio. */
const UTE_MEMBER_SEED: { companyId: string; shareBps: number; role: string }[] = [
  { companyId: "campamentos-los-cobres", shareBps: 3000, role: "Alojamiento y módulos · representante de la UTE" },
  { companyId: "catering-altiplano", shareBps: 2400, role: "Comedor y viandas" },
  { companyId: "hys-ambato", shareBps: 1200, role: "Higiene, seguridad y EPP" },
  { companyId: "transportes-puna", shareBps: 1800, role: "Traslado de personal y cargas" },
  { companyId: "electro-andina", shareBps: 1600, role: "Tendido eléctrico y grupos electrógenos" },
];

function buildMembers(): UteMember[] {
  let local = 0;
  return UTE_MEMBER_SEED.map((m) => {
    const isLocal = COMPANY_BY_ID[m.companyId].isLocal;
    if (isLocal) local += m.shareBps;
    return {
      ...m,
      sharePct: m.shareBps / 100,
      isLocal,
      escrowUsdc: (UTE_ESCROW_USDC * m.shareBps) / 10_000,
      payoutUsdc: (UTE_PAYMENT_USDC * m.shareBps) / 10_000,
      localBpsAfter: local,
    };
  });
}

const UTE_MEMBERS = buildMembers();

export const DEMO_UTE = {
  id: "ute-campamento-cauchari",
  name: "UTE Campamento Cauchari",
  tender: {
    title: "Servicio integral de campamento — Proyecto litio Cauchari",
    operator: "Operadora minera (demo)",
    location: "Salar de Cauchari, Jujuy",
    /** Rubros que pide el pliego: uno por socio. */
    requiredRubros: ["campamento", "catering", "hse", "transporte", "electricidad"] as RubroKey[],
    closesIn: "Cierra en 12 días",
    amountLabel: "Contrato estimado: 1,2 M USDC / año",
  },
  members: UTE_MEMBERS as readonly UteMember[],
  memberIds: UTE_MEMBERS.map((m) => m.companyId) as readonly string[],
  /** Integración local final, calculada de los socios de Jujuy (5800 = 58 %). */
  localBps: UTE_MEMBERS[UTE_MEMBERS.length - 1].localBpsAfter,
  requiredLocalBps: REQUIRED_LOCAL_BPS,
  maxMembers: MAX_MEMBERS,
  /** Chip del agente. */
  aiChip: "Agente IA: pliego validado · contrato Art. 1464 redactado",
  /** Fondo Común Operativo en custodia. */
  escrowUsdc: UTE_ESCROW_USDC,
  /** Pago entrante de ejemplo de la operadora. */
  paymentUsdc: UTE_PAYMENT_USDC,
  paymentLabel: "Certificado de avance N.º 1",
  /** Tiempo de liquidación mostrado en el contador. */
  settlementMs: 400,
  settlementLabel: "< 1 s",
  /** Caso negativo: este socio no firma → el bloque se desarma y vuelve la plata. */
  negativeCase: {
    companyId: "hys-ambato",
    title: "Falta una firma",
    body: "Higiene y Seguridad Ambato no firmó antes del cierre. La UTE se desarma y cada socio recupera su aporte.",
    refundLabel: "Reembolso automático",
    refundUsdc: UTE_ESCROW_USDC,
  },
  sealedLabel: "UTE sellada · 5 de 5 firmas",
  certificate: {
    code: "UTE-CAU-2026-0042",
    href: "/verify/demo",
    caption: "Certificado QR auditable",
    hash: "4be7a91c0d35f2867a1e9b04c6d8f3527e0a1c94b6d2e7385f0a9c1d4b7e26a8",
  },
} as const;

/** Módulos de un QR falso (21×21, determinista) para dibujar el certificado sin dependencias. */
export const CERTIFICATE_QR: readonly (readonly boolean[])[] = (() => {
  const n = 21;
  const rnd = seededRandom(LAYOUT_SEED + 42);
  const finder = (r: number, c: number, r0: number, c0: number) => {
    const dr = r - r0;
    const dc = c - c0;
    if (dr < -1 || dr > 7 || dc < -1 || dc > 7) return null; // fuera del patrón + separador
    if (dr < 0 || dr > 6 || dc < 0 || dc > 6) return false;
    const edge = dr === 0 || dr === 6 || dc === 0 || dc === 6;
    const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
    return edge || core;
  };
  return Array.from({ length: n }, (_, r) =>
    Array.from({ length: n }, (_, c) => {
      const random = rnd() < 0.48;
      const f = finder(r, c, 0, 0) ?? finder(r, c, 0, n - 7) ?? finder(r, c, n - 7, 0);
      if (f !== null) return f;
      if (r === 6 || c === 6) return (r + c) % 2 === 0; // timing
      return random;
    }),
  );
})();

// ───────────────────────────── Copy ─────────────────────────────

export interface Cta {
  label: string;
  href: string;
}

export const HERO = {
  eyebrow: "Consorcios mineros · Triángulo del Litio",
  title: "Armá tu UTE minera en días, no en meses.",
  subtitle:
    "Verificá a tus socios, firmá en conjunto y cobrá tu parte automáticamente. Sin papeles que se adulteran, sin socios que retienen pagos.",
  primaryCta: { label: "Reclamá tu Pasaporte PyME", href: "/dashboard" } as Cta,
  secondaryCta: { label: "Soy operadora: verificar un certificado", href: "/verify/demo" } as Cta,
  /** Leyenda para la escena del ecosistema. */
  legend: "Cada cubo es una PyME proveedora de Jujuy, Salta o Catamarca.",
  scrollHint: "Scrolleá para ver cómo se arma una UTE",
} as const;

export type StepId = "pasaporte" | "armado" | "firma" | "liquidacion";

export interface Step {
  id: StepId;
  number: string;
  eyebrow: string;
  title: string;
  body: string;
  stat: { value: string; label: string };
  /** Tres ideas cortas para listas o chips. */
  points: string[];
}

export const STEPS: readonly Step[] = [
  {
    id: "pasaporte",
    number: "01",
    eyebrow: "Pasaporte PyME",
    title: "Auditá a un socio en 1 clic.",
    body: "Subís tu legajo una sola vez: libre deuda de AFIP, ART, Registro 290, ISO, seguros. Queda cifrado y sellado. Cualquier socio comprueba que está vigente sin ver tus secretos comerciales.",
    stat: { value: "1 clic", label: "para saber si los papeles de un socio están al día" },
    points: ["Tus documentos quedan cifrados", "El sello no se puede adulterar", "Se vence solo cuando vence un papel"],
  },
  {
    id: "armado",
    number: "02",
    eyebrow: "Sala de Armado + IA",
    title: "Juntá a los socios que pide el pliego.",
    body: "Cargás la licitación y el agente cruza lo que hace cada PyME contra el pliego, valida el cupo local del 30 % y redacta el contrato constitutivo de la UTE.",
    stat: { value: "≥ 30 %", label: "de integración local, validado antes de firmar" },
    points: ["De 2 a 8 PyMEs por UTE", "Cupo local siempre a la vista", "Contrato Art. 1464 listo para firmar"],
  },
  {
    id: "firma",
    number: "03",
    eyebrow: "Firma + Escrow todo-o-nada",
    title: "Firman todos, o no firma nadie.",
    body: "Cada socio firma y aporta su parte al fondo común. Si alguno no firma antes del cierre, la UTE se desarma y la plata vuelve sola a cada uno. Si firman todos, la operadora recibe un certificado QR que puede auditar.",
    stat: { value: "100 %", label: "de reembolso automático si falta una firma" },
    points: ["Nadie custodia la plata de otro", "Reembolso sin trámites", "Certificado QR para la operadora"],
  },
  {
    id: "liquidacion",
    number: "04",
    eyebrow: "Liquidación atómica",
    title: "Cobrás tu parte en menos de un segundo.",
    body: "Cada pago de la operadora se divide solo, según el porcentaje exacto de cada PyME. Nadie retiene tu plata y nadie hace la cuenta a mano.",
    stat: { value: "< 1 s", label: "desde que paga la operadora hasta que cobrás" },
    points: ["Cada socio cobra su porcentaje exacto", "Sin intermediarios", "Todo queda trazado"],
  },
];

/** Etiquetas sueltas de UI que comparten las escenas. */
export const UI = {
  localBar: "Integración local",
  localBarHint: "Mínimo 30 % (Dec. 290 de Jujuy)",
  localMarker: "PyME de Jujuy · suma al cupo local",
  tenderEyebrow: "Licitación",
  requiredRubros: "Rubros requeridos",
  escrow: "Fondo común en custodia",
  signed: "Firmó",
  notSigned: "No firmó",
  incomingPayment: "Pago de la operadora",
  settledIn: "Liquidado en",
  share: "Participación",
  hoverHint: "Tocá un cubo para ver su ficha",
} as const;

export const CLOSING = {
  eyebrow: "Empezá hoy",
  title: "Tu próxima licitación no tiene por qué esperar meses.",
  subtitle: "Reclamá tu Pasaporte PyME, sumá a tus socios y presentate como UTE con todo en regla.",
  primaryCta: HERO.primaryCta,
  secondaryCta: HERO.secondaryCta,
} as const;

export interface TrustBadge {
  id: "solana" | "usdc" | "sha256" | "ccycn";
  label: string;
  detail: string;
}

export const TRUST_BADGES: readonly TrustBadge[] = [
  { id: "solana", label: "Solana", detail: "Registro público, liquidación en menos de 1 s" },
  { id: "usdc", label: "USDC", detail: "Dólar digital 1 a 1, sin volatilidad" },
  { id: "sha256", label: "Atestaciones SHA-256", detail: "Cada documento queda sellado y es comprobable" },
  { id: "ccycn", label: "UTE · CCyCN", detail: "Arts. 1463–1469 del Código Civil y Comercial" },
];

export interface FaqItem {
  q: string;
  /** Respuesta corta del brief. */
  short: string;
  a: string;
}

export const FAQ: readonly FaqItem[] = [
  {
    q: "¿Necesito saber de cripto?",
    short: "No.",
    a: "No. Entrás con tu mail, subís tus papeles y firmás. La tecnología queda atrás: vos ves pesos, dólares y porcentajes.",
  },
  {
    q: "¿Qué pasa si un socio no firma?",
    short: "Reembolso automático.",
    a: "La UTE no se sella y cada socio recupera su aporte de forma automática. Nadie tiene que reclamarle nada a nadie.",
  },
  {
    q: "¿Es legal?",
    short: "Sí: UTE Arts. 1463–1469 CCyCN.",
    a: "Sí. El contrato es una Unión Transitoria de los Arts. 1463 a 1469 del Código Civil y Comercial, redactado según el Art. 1464.",
  },
];

export const FOOTER = {
  brand: "Cubos",
  tagline: "Consorcios mineros para PyMEs del Triángulo del Litio.",
  note: "Demo de hackathon. Las empresas, montos y certificados son de ejemplo.",
} as const;
