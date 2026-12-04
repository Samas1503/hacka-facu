import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { AiService } from "@hacka/backend/ai/ai.service";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { MemoryRateLimiter } from "@hacka/backend/ports/memory/rate-limit";
import {
  InMemoryAttestationsReader,
  InMemoryTenderReader,
} from "@hacka/backend/services/matching.deps";
import { MatchResponse } from "@hacka/shared/api/matching";
import type { TenderRequirements } from "@hacka/shared/domain";
import * as route from "./route";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));

const TENDER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const user: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: "So11111111111111111111111111111111111111112",
  role: "user",
};
const REQ: TenderRequirements = {
  title: "Pliego",
  miningCompany: "Minera",
  deadline: null,
  requiredLocalBps: 3000,
  minFleet: { trucks: 4, machines: 0 },
  requiredCertifications: ["ISO 9001"],
  requiredExperienceYears: 0,
  requiredServices: ["Movimiento de suelos"],
  bidGuaranteePct: null,
  estimatedAmountUsd: null,
};

async function seed() {
  const companies = new InMemoryCompaniesStore();
  const attestations = new InMemoryAttestationsReader();
  const tenders = new InMemoryTenderReader();
  tenders.set({ id: TENDER_ID, deadline: null, requirements: REQ });
  const specs = [
    { name: "Local Suelos SRL", local: true, caps: { services: ["movimiento de suelos"] } },
    { name: "Foránea ISO SA", local: false, caps: { certifications: ["iso 9001"], fleet: { trucks: 5, machines: 0 } } },
  ];
  let i = 0;
  for (const s of specs) {
    const c = await companies.create({
      legalName: s.name,
      cuit: String(30700000000 + ++i),
      cuitCommitment: "c".repeat(64),
      rubro: "minería",
      isLocalJujuy: s.local,
      capabilities: s.caps,
      authorityWallet: null,
      status: "VERIFIED",
      consentAt: new Date(),
      createdBy: user.userId,
    });
    attestations.set(c.id, { expiresAt: new Date(Date.now() + 365 * 86_400_000), isLocal: s.local });
  }
  overrideContainer({
    companiesStore: companies,
    attestationsReader: attestations,
    tenderReader: tenders,
    rateLimiter: new MemoryRateLimiter(),
    aiService: new AiService({ config: {} }),
  });
}

const post = (id = TENDER_ID) =>
  route.POST(new Request(`http://localhost:3000/api/tenders/${id}/matches`, { method: "POST" }), {
    params: Promise.resolve({ id }),
  });

beforeEach(async () => {
  await seed();
  setSessionForTests(user);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("POST /api/tenders/:id/matches", () => {
  it("devuelve la propuesta de fallback con el schema compartido", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    const parsed = MatchResponse.parse(data);
    expect(parsed.proposals).toHaveLength(1);
    expect(parsed.proposals[0].source).toBe("fallback");
    expect(parsed.proposals[0].suggestedBps.reduce((a, b) => a + b, 0)).toBe(10000);
    expect(parsed.proposals[0].localShareBps).toBeGreaterThanOrEqual(3000);
    expect(parsed.proposals[0].checklist.every((c) => c.covered)).toBe(true);
  });

  it("401 sin sesión, 400 con id inválido, 404 si no existe", async () => {
    setSessionForTests(null);
    expect((await post()).status).toBe(401);
    setSessionForTests(user);
    expect((await post("no-uuid")).status).toBe(400);
    expect((await post("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")).status).toBe(404);
  });

  it("rate limit: la 11.ª llamada en la hora devuelve 429", async () => {
    for (let i = 0; i < 10; i++) {
      expect((await post()).status).toBe(200);
    }
    const res = await post();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    const body = await res.json();
    expect(body.error.code).toBe("RATE_LIMITED");
  });
});
