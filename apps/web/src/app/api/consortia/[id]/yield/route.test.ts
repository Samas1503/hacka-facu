import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSessionForTests, setSessionForTests, type Session } from "@hacka/backend/auth/session";
import { overrideContainer, resetContainer } from "@hacka/backend/container";
import { InMemoryCompaniesStore } from "@hacka/backend/ports/memory/companies";
import { InMemoryConsortiumYieldReader } from "@hacka/backend/services/matching.deps";
import { ConsortiumYieldResponse } from "@hacka/shared/api/yield";
import * as route from "./route";

vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));

const ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const member: Session = {
  userId: "11111111-1111-4111-8111-111111111111",
  wallet: "So11111111111111111111111111111111111111112",
  role: "user",
};
const stranger: Session = { ...member, userId: "22222222-2222-4222-8222-222222222222" };

const get = (id = ID) =>
  route.GET(new Request(`http://localhost:3000/api/consortia/${id}/yield`), {
    params: Promise.resolve({ id }),
  });

beforeEach(async () => {
  const companies = new InMemoryCompaniesStore();
  const company = await companies.create({
    legalName: "Socia SRL",
    cuit: "30711111111",
    cuitCommitment: "c".repeat(64),
    rubro: "minería",
    isLocalJujuy: true,
    capabilities: {},
    authorityWallet: null,
    status: "VERIFIED",
    consentAt: new Date(),
    createdBy: member.userId,
  });
  await companies.addMember(company.id, member.userId, "owner");
  const consortia = new InMemoryConsortiumYieldReader();
  consortia.set(ID, {
    status: "SEALED",
    fundTotal: BigInt(100_000_000_000),
    sealedAt: new Date(Date.now() - 30 * 86_400_000),
    closedAt: null,
    memberCompanyIds: [company.id],
  });
  overrideContainer({ companiesStore: companies, consortiumYieldReader: consortia, simulatedApyBps: 500 });
  setSessionForTests(member);
});

afterEach(() => {
  resetContainer();
  resetSessionForTests();
});

describe("GET /api/consortia/:id/yield", () => {
  it("devuelve el rendimiento simulado para un miembro", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    const { data } = await res.json();
    const parsed = ConsortiumYieldResponse.parse(data);
    expect(parsed.simulated).toBe(true);
    expect(parsed.apyBps).toBe(500);
    expect(parsed.principal).toBe("100000000000");
    // ≈ 30 días (unos ms más por el tiempo de ejecución del test).
    const accrued = BigInt(parsed.accrued);
    expect(accrued >= BigInt(410_958_904)).toBe(true);
    expect(accrued < BigInt(411_000_000)).toBe(true);
  });

  it("403 a no miembros, 401 sin sesión, 404 si no existe", async () => {
    setSessionForTests(stranger);
    expect((await get()).status).toBe(403);
    setSessionForTests(null);
    expect((await get()).status).toBe(401);
    setSessionForTests(member);
    expect((await get("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee")).status).toBe(404);
  });
});
