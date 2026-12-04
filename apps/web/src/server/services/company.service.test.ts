import { describe, expect, it } from "vitest";

import { AppError } from "@/server/errors";
import { InMemoryCompaniesStore } from "@/server/ports/memory/companies";
import { cuitCommitment } from "@hacka/shared/hashing";
import { CompanyService, type Actor } from "./company.service";
import {
  VALID_CUIT,
  VALID_CUIT_2,
  WALLET,
} from "../../../test/fixtures/documents";

const PEPPER = "pepper-de-test";
const owner: Actor = { userId: "11111111-1111-4111-8111-111111111111", role: "user" };
const stranger: Actor = { userId: "22222222-2222-4222-8222-222222222222", role: "user" };
const attester: Actor = { userId: "33333333-3333-4333-8333-333333333333", role: "attester" };

function setup() {
  const store = new InMemoryCompaniesStore();
  const service = new CompanyService(store, () => PEPPER);
  return { store, service };
}

const input = {
  legalName: "Metalúrgica Andina SRL",
  cuit: VALID_CUIT,
  rubro: "metalúrgica",
  isLocalJujuy: true,
  authorityWallet: WALLET,
};

async function expectAppError(p: Promise<unknown>, code: string) {
  const err = await p.catch((e: unknown) => e);
  expect(err).toBeInstanceOf(AppError);
  expect((err as AppError).code).toBe(code);
}

describe("CompanyService", () => {
  it("crea la empresa PENDING_VERIFICATION, con commitment y owner", async () => {
    const { store, service } = setup();
    const created = await service.create(owner.userId, input);

    expect(created.status).toBe("PENDING_VERIFICATION");
    expect(created.cuitMasked).toBe("20-XXXXXXXX-6");
    expect(created.cuit).toBe(VALID_CUIT);

    const record = await store.findById(created.id);
    expect(record?.cuitCommitment).toBe(await cuitCommitment(PEPPER, VALID_CUIT));
    expect(record?.createdBy).toBe(owner.userId);
    expect(await store.isMember(created.id, owner.userId)).toBe(true);
    expect(await store.listByUser(owner.userId)).toEqual([
      expect.objectContaining({ role: "owner" }),
    ]);
  });

  it("rechaza CUIT con dígito verificador inválido", async () => {
    const { service } = setup();
    await expectAppError(
      service.create(owner.userId, { ...input, cuit: "20123456785" }),
      "VALIDATION",
    );
  });

  it("CUIT duplicado → CONFLICT", async () => {
    const { service } = setup();
    await service.create(owner.userId, input);
    await expectAppError(
      service.create(stranger.userId, { ...input, legalName: "Otra" }),
      "CONFLICT",
    );
  });

  it("sin CUIT_PEPPER → INTERNAL", async () => {
    const service = new CompanyService(new InMemoryCompaniesStore(), () => undefined);
    await expectAppError(service.create(owner.userId, input), "INTERNAL");
  });

  it("perfil: CUIT completo solo para miembros o attester", async () => {
    const { service } = setup();
    const { id } = await service.create(owner.userId, input);

    expect((await service.getPublicProfile(id, owner)).cuit).toBe(VALID_CUIT);
    expect((await service.getPublicProfile(id, attester)).cuit).toBe(VALID_CUIT);

    const forStranger = await service.getPublicProfile(id, stranger);
    expect(forStranger.cuit).toBeUndefined();
    expect(forStranger.cuitMasked).toBe("20-XXXXXXXX-6");
    expect(JSON.stringify(forStranger)).not.toContain(VALID_CUIT);

    await expectAppError(
      service.getPublicProfile(crypto.randomUUID(), owner),
      "NOT_FOUND",
    );
  });

  it("list filtra por verified/local/rubro/q, enmascara y pagina", async () => {
    const { store, service } = setup();
    const a = await service.create(owner.userId, input);
    const b = await service.create(owner.userId, {
      ...input,
      legalName: "Logística Puna SA",
      cuit: VALID_CUIT_2,
      rubro: "logística",
      isLocalJujuy: false,
    });
    await store.setStatus(b.id, "VERIFIED");

    expect((await service.list({ verified: true })).items.map((c) => c.id)).toEqual([b.id]);
    expect((await service.list({ verified: false })).items.map((c) => c.id)).toEqual([a.id]);
    expect((await service.list({ local: true })).items.map((c) => c.id)).toEqual([a.id]);
    expect((await service.list({ rubro: "Logística" })).items.map((c) => c.id)).toEqual([b.id]);
    expect((await service.list({ q: "andina" })).items.map((c) => c.id)).toEqual([a.id]);

    const all = await service.list({});
    expect(all.items.every((c) => c.cuit === undefined)).toBe(true);

    const page1 = await service.list({ limit: 1 });
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).toBe(page1.items[0].id);
    const page2 = await service.list({ limit: 1, cursor: page1.nextCursor! });
    expect(page2.items).toHaveLength(1);
    expect(page2.items[0].id).not.toBe(page1.items[0].id);
    expect(page2.nextCursor).toBeNull();
  });

  it("update: solo miembros, sin tocar CUIT ni estado", async () => {
    const { store, service } = setup();
    const { id } = await service.create(owner.userId, input);

    const updated = await service.update(
      id,
      { rubro: "vial", capabilities: { experienceYears: 5 } },
      owner,
    );
    expect(updated.rubro).toBe("vial");
    expect(updated.capabilities).toEqual({ experienceYears: 5 });
    expect(updated.legalName).toBe(input.legalName);

    await expectAppError(service.update(id, { rubro: "x" }, stranger), "FORBIDDEN");
    await expectAppError(
      service.update(id, { cuit: VALID_CUIT_2 } as never, owner),
      "VALIDATION",
    );
    await expectAppError(
      service.update(id, { status: "VERIFIED" } as never, owner),
      "VALIDATION",
    );
    const record = await store.findById(id);
    expect(record?.cuit).toBe(VALID_CUIT);
    expect(record?.status).toBe("PENDING_VERIFICATION");
  });
});
