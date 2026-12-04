import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AiService, type StructuredGenerator } from "@hacka/backend/ai/ai.service";
import { DEMO_TENDER_REQUIREMENTS } from "@hacka/backend/ai/demo-tender";
import {
  resetSessionForTests,
  setSessionForTests,
  type Session,
} from "@hacka/backend/auth/session";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { ScraperError } from "@hacka/backend/integrations/firecrawl";
import { MemoryRateLimiter } from "@hacka/backend/ports/memory/rate-limit";
import { InMemoryTendersStore } from "@hacka/backend/ports/memory/tenders";
import { PdfService } from "@hacka/backend/pdf/pdf.service";
import type { TenderScraper } from "@hacka/backend/services/tender.service";
import { CreateTenderResponse, ListTendersResponse } from "@hacka/shared/api/tenders";
import type { TenderRequirements } from "@hacka/shared/domain";
import { FakeStorage, WALLET, fakePdf } from "@hacka/backend/testing/fixtures/documents";

import * as tendersRoute from "./route";
import * as tenderRoute from "./[id]/route";

vi.mock("next/server", () => ({
  connection: vi.fn(async () => undefined),
}));

const BASE = "http://localhost:3000";
const user: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: WALLET,
  role: "user",
};
const other: Session = {
  userId: "22222222-2222-4222-8222-222222222222",
  wallet: WALLET,
  role: "user",
};

const AI_REQS: TenderRequirements = {
  title: "Transporte de mineral — Mina Pirquitas 2027",
  miningCompany: "Pirquitas Mining SA",
  deadline: "2027-02-15T12:00:00-03:00",
  requiredLocalBps: 4000,
  minFleet: { trucks: 10, machines: 3 },
  requiredCertifications: ["ISO 9001"],
  requiredExperienceYears: 3,
  requiredServices: ["transporte de mineral"],
  bidGuaranteePct: 2,
  estimatedAmountUsd: 1_200_000,
};

const PLIEGO_MD = [
  "# Pliego de bases y condiciones",
  "",
  "Licitación: Transporte de mineral — Mina Pirquitas 2027.",
  "Comitente: Pirquitas Mining SA. Cupo local Jujuy mínimo: 40 %.",
].join("\n");

let storage: FakeStorage;
let store: InMemoryTendersStore;
let generator: ReturnType<typeof vi.fn<StructuredGenerator>>;
let scrape: ReturnType<typeof vi.fn<TenderScraper["scrape"]>>;

function setAi(opts: { configured: boolean }) {
  overrideContainer({
    aiService: new AiService({
      generator: generator as unknown as StructuredGenerator,
      config: opts.configured ? { model: "test/model-1", apiKey: "k" } : {},
    }),
  });
}

beforeEach(() => {
  storage = new FakeStorage();
  store = new InMemoryTendersStore();
  generator = vi.fn<StructuredGenerator>(async () => structuredClone(AI_REQS) as never);
  scrape = vi.fn<TenderScraper["scrape"]>(async () => ({ markdown: PLIEGO_MD }));
  overrideContainer({
    tendersStore: store,
    storageService: storage,
    scraperService: { scrape },
    rateLimiter: new MemoryRateLimiter(),
  });
  setAi({ configured: true });
  setSessionForTests(user);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function postUrl(url: string, ip = "10.0.0.1"): Request {
  return new Request(`${BASE}/api/tenders`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ url }),
  });
}

function postFile(bytes: Uint8Array, name = "pliego.pdf"): Request {
  const form = new FormData();
  form.set(
    "file",
    new File([bytes as Uint8Array<ArrayBuffer>], name, { type: "application/pdf" }),
  );
  return new Request(`${BASE}/api/tenders`, { method: "POST", body: form });
}

function patch(id: string, body: unknown): Request {
  return new Request(`${BASE}/api/tenders/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/tenders (URL)", () => {
  it("scrapea, extrae con IA y guarda los requisitos", async () => {
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(CreateTenderResponse.safeParse(data).success).toBe(true);
    expect(data).toMatchObject({
      title: AI_REQS.title,
      miningCompany: AI_REQS.miningCompany,
      requiredLocalBps: 4000,
      sourceUrl: "https://minera.example/pliego",
      hasPdf: false,
      aiModel: "test/model-1",
      aiFallback: false,
      requirements: AI_REQS,
    });
    expect(data.deadline).toBe(new Date(AI_REQS.deadline!).toISOString());
    expect(scrape).toHaveBeenCalledWith("https://minera.example/pliego");
    // El texto scrapeado llega delimitado como dato.
    expect(generator.mock.calls[0][0].prompt).toContain("<pliego>");
    expect(generator.mock.calls[0][0].prompt).toContain("Pirquitas Mining SA");

    const saved = await store.findById(data.id);
    expect(saved).toMatchObject({
      createdBy: user.userId,
      aiModel: "test/model-1",
      requiredLocalBps: 4000,
      requirements: AI_REQS,
    });
  });

  it("sin Firecrawl configurado → 400 pidiendo el PDF", async () => {
    scrape.mockRejectedValueOnce(
      new ScraperError("NOT_CONFIGURED", "Firecrawl no está configurado"),
    );
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION");
    expect(body.error.message).toMatch(/subí el PDF del pliego/);
    expect(body.error.details).toEqual({ reason: "NOT_CONFIGURED" });
    expect(generator).not.toHaveBeenCalled();
    expect((await store.list({ limit: 10 })).items).toHaveLength(0);
  });

  it("error inesperado del scraper → 400 pidiendo el PDF", async () => {
    scrape.mockRejectedValueOnce(new Error("boom"));
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/subí el PDF del pliego/);
  });

  it("URL inválida → 400 de validación", async () => {
    const res = await tendersRoute.POST(postUrl("no-es-url"));
    expect(res.status).toBe(400);
    expect(scrape).not.toHaveBeenCalled();
  });

  it("IA sin configurar → fallback y aiFallback: true", async () => {
    setAi({ configured: false });
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.aiFallback).toBe(true);
    expect(data.aiModel).toBe("fallback");
    expect(data.requirements).toEqual(DEMO_TENDER_REQUIREMENTS);
    expect(generator).not.toHaveBeenCalled();
  });

  it("IA que falla → fallback y aiFallback: true", async () => {
    generator.mockRejectedValueOnce(new Error("gateway caído"));
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    const { data } = await res.json();
    expect(data.aiFallback).toBe(true);
  });

  it("Content-Type no soportado → 415", async () => {
    const res = await tendersRoute.POST(
      new Request(`${BASE}/api/tenders`, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "https://minera.example/pliego",
      }),
    );
    expect(res.status).toBe(415);
  });
});

describe("POST /api/tenders (PDF)", () => {
  it("extrae el texto, guarda PDF + texto en Blob privado y los requisitos", async () => {
    const pdf = await new PdfService().render(PLIEGO_MD);
    const res = await tendersRoute.POST(postFile(pdf));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data).toMatchObject({
      hasPdf: true,
      sourceUrl: null,
      aiFallback: false,
      requirements: AI_REQS,
    });
    expect(generator.mock.calls[0][0].prompt).toContain("Pirquitas Mining SA");

    const saved = (await store.findById(data.id))!;
    expect(saved.pdfBlobPath).toMatch(/^tenders\/[0-9a-f-]{36}\.pdf$/);
    expect(saved.rawTextBlobPath).toBe(saved.pdfBlobPath!.replace(/\.pdf$/, ".txt"));
    // Sin el nombre original en la ruta.
    expect(saved.pdfBlobPath).not.toContain("pliego");

    const pdfBlob = storage.blobs.get(saved.pdfBlobPath!)!;
    expect(pdfBlob.contentType).toBe("application/pdf");
    expect(pdfBlob.bytes).toEqual(pdf);
    const txt = new TextDecoder().decode(storage.blobs.get(saved.rawTextBlobPath!)!.bytes);
    expect(txt).toContain("Pirquitas Mining SA");
  });

  it("archivo que no es PDF → 400", async () => {
    const res = await tendersRoute.POST(
      postFile(new TextEncoder().encode("hola, no soy un pdf"), "x.pdf"),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/no es un PDF/);
    expect(storage.blobs.size).toBe(0);
    expect(generator).not.toHaveBeenCalled();
  });

  it("PDF corrupto (solo magic bytes) → 400", async () => {
    const res = await tendersRoute.POST(postFile(fakePdf()));
    expect(res.status).toBe(400);
    expect(storage.blobs.size).toBe(0);
  });

  it("PDF > 4 MB → 400", async () => {
    const big = new Uint8Array(4 * 1024 * 1024 + 1);
    big.set(new TextEncoder().encode("%PDF-1.7\n"));
    const res = await tendersRoute.POST(postFile(big));
    expect(res.status).toBe(400);
    expect((await res.json()).error.message).toMatch(/4 MB/);
  });

  it("multipart sin file → 400", async () => {
    const form = new FormData();
    form.set("otro", "x");
    const res = await tendersRoute.POST(
      new Request(`${BASE}/api/tenders`, { method: "POST", body: form }),
    );
    expect(res.status).toBe(400);
  });
});

describe("GET /api/tenders y /api/tenders/:id", () => {
  it("lista (más nuevas primero), filtra por q, pagina y devuelve el detalle", async () => {
    const a = (await (await tendersRoute.POST(postUrl("https://a.example/p"))).json()).data;
    generator.mockResolvedValueOnce({
      ...AI_REQS,
      title: "Mantenimiento de caminos — Salar de Olaroz",
      miningCompany: "Litio Puna SA",
    } as never);
    const b = (await (await tendersRoute.POST(postUrl("https://b.example/p"))).json()).data;

    const res = await tendersRoute.GET(new Request(`${BASE}/api/tenders?limit=1`));
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(ListTendersResponse.safeParse(data).success).toBe(true);
    expect(data.items).toHaveLength(1);
    expect(data.nextCursor).toBe(data.items[0].id);
    const page2 = (
      await (
        await tendersRoute.GET(
          new Request(`${BASE}/api/tenders?limit=1&cursor=${data.nextCursor}`),
        )
      ).json()
    ).data;
    expect(page2.nextCursor).toBeNull();
    expect(new Set([data.items[0].id, page2.items[0].id])).toEqual(new Set([a.id, b.id]));

    const q = (await (await tendersRoute.GET(new Request(`${BASE}/api/tenders?q=olaroz`))).json())
      .data;
    expect(q.items.map((t: { id: string }) => t.id)).toEqual([b.id]);

    const detail = await tenderRoute.GET(new Request(`${BASE}/api/tenders/${a.id}`), params(a.id));
    expect(detail.status).toBe(200);
    expect((await detail.json()).data.requirements).toEqual(AI_REQS);
  });

  it("cursor inválido → 400; id inexistente → 404; id no-uuid → 400", async () => {
    expect(
      (await tendersRoute.GET(new Request(`${BASE}/api/tenders?cursor=nope`))).status,
    ).toBe(400);
    const missing = "99999999-9999-4999-8999-999999999999";
    expect(
      (await tenderRoute.GET(new Request(`${BASE}/api/tenders/${missing}`), params(missing)))
        .status,
    ).toBe(404);
    expect(
      (await tenderRoute.GET(new Request(`${BASE}/api/tenders/x`), params("x"))).status,
    ).toBe(400);
  });
});

describe("PATCH /api/tenders/:id", () => {
  async function create(): Promise<string> {
    const res = await tendersRoute.POST(postUrl("https://minera.example/pliego"));
    return (await res.json()).data.id;
  }

  it("corrige requisitos y sincroniza columnas derivadas", async () => {
    const id = await create();
    const res = await tenderRoute.PATCH(
      patch(id, {
        requiredLocalBps: 3500,
        minFleet: { trucks: 6, machines: 2 },
        deadline: "2027-03-01T15:00:00-03:00",
        title: "Título corregido",
      }),
      params(id),
    );
    expect(res.status).toBe(200);
    const { data } = await res.json();
    expect(data.requiredLocalBps).toBe(3500);
    expect(data.title).toBe("Título corregido");
    expect(data.deadline).toBe("2027-03-01T18:00:00.000Z");
    expect(data.requirements).toMatchObject({
      ...AI_REQS,
      requiredLocalBps: 3500,
      minFleet: { trucks: 6, machines: 2 },
      deadline: "2027-03-01T15:00:00-03:00",
      title: "Título corregido",
    });
    // Campo no enviado: se conserva (sin default 3000).
    const res2 = await tenderRoute.PATCH(patch(id, { requiredExperienceYears: 7 }), params(id));
    expect((await res2.json()).data.requiredLocalBps).toBe(3500);
  });

  it("valida contra TenderRequirementsSchema", async () => {
    const id = await create();
    for (const body of [
      { requiredLocalBps: 20000 },
      { minFleet: { trucks: -1, machines: 0 } },
      { deadline: "mañana" },
      { campoDesconocido: true },
      {},
    ]) {
      const res = await tenderRoute.PATCH(patch(id, body), params(id));
      expect(res.status, JSON.stringify(body)).toBe(400);
    }
    expect((await store.findById(id))!.requirements).toEqual(AI_REQS);
  });

  it("otro usuario no puede editar → 403", async () => {
    const id = await create();
    setSessionForTests(other);
    const res = await tenderRoute.PATCH(patch(id, { requiredExperienceYears: 1 }), params(id));
    expect(res.status).toBe(403);
  });
});

describe("seguridad", () => {
  it("rate limit IA: 429 tras 10 creaciones por hora", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await tendersRoute.POST(postUrl("https://minera.example/p", "10.9.9.9"))).status).toBe(
        200,
      );
    }
    const res = await tendersRoute.POST(postUrl("https://minera.example/p", "10.9.9.9"));
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect(scrape).toHaveBeenCalledTimes(10);
  });

  it("sin sesión → 401 en todos los endpoints", async () => {
    setSessionForTests(null);
    const id = "99999999-9999-4999-8999-999999999999";
    const responses = await Promise.all([
      tendersRoute.POST(postUrl("https://minera.example/p")),
      tendersRoute.GET(new Request(`${BASE}/api/tenders`)),
      tenderRoute.GET(new Request(`${BASE}/api/tenders/${id}`), params(id)),
      tenderRoute.PATCH(patch(id, { requiredExperienceYears: 1 }), params(id)),
    ]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401]);
    expect(scrape).not.toHaveBeenCalled();
  });
});
