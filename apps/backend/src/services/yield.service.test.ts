import { describe, expect, it } from "vitest";
import type { ConsortiumStatus } from "@consorcios/shared/domain";
import { accruedYield, estimateYield } from "./yield.service";
import type { ConsortiumForYield } from "./matching.deps";

const DAY = 24 * 60 * 60 * 1000;
const SEALED_AT = new Date("2026-11-01T12:00:00Z");
/** 100.000 USDC en unidades mínimas (6 decimales). */
const FUND = BigInt(100_000) * BigInt(1_000_000);

function c(status: ConsortiumStatus, extra: Partial<ConsortiumForYield> = {}): ConsortiumForYield {
  return { status, fundTotal: FUND, sealedAt: SEALED_AT, closedAt: null, memberCompanyIds: [], ...extra };
}

describe("YieldService (simulado)", () => {
  it("antes de SEALED: accrued 0 y since null", () => {
    for (const status of ["DRAFT", "OPEN"] as const) {
      const out = estimateYield(c(status, { sealedAt: null }), 500, new Date(SEALED_AT.getTime() + 30 * DAY));
      expect(out).toEqual({ principal: FUND.toString(), apyBps: 500, accrued: "0", since: null, simulated: true });
    }
  });

  it("30 días al 5% sobre 100.000 USDC = 410,958904 USDC exactos", () => {
    // 100_000_000_000 × 500 × 30 / (10000 × 365) = 410_958_904,1… → trunca a 410958904.
    const expected = (FUND * BigInt(500) * BigInt(30)) / (BigInt(10000) * BigInt(365));
    expect(expected).toBe(BigInt(410_958_904));
    const out = estimateYield(c("SEALED"), 500, new Date(SEALED_AT.getTime() + 30 * DAY));
    expect(out.accrued).toBe("410958904");
    expect(out.since).toBe(SEALED_AT.toISOString());
    expect(out.simulated).toBe(true);
    expect(accruedYield(FUND, 500, 30 * DAY)).toBe(expected);
  });

  it("sigue rindiendo en AWARDED y se congela en CLOSED", () => {
    const later = new Date(SEALED_AT.getTime() + 90 * DAY);
    expect(BigInt(estimateYield(c("AWARDED"), 500, later).accrued)).toBe(
      accruedYield(FUND, 500, 90 * DAY),
    );
    const closedAt = new Date(SEALED_AT.getTime() + 30 * DAY);
    const a = estimateYield(c("CLOSED", { closedAt }), 500, later);
    const b = estimateYield(c("CLOSED", { closedAt }), 500, new Date(later.getTime() + 365 * DAY));
    expect(a.accrued).toBe("410958904");
    expect(b.accrued).toBe(a.accrued);
    expect(a.simulated).toBe(true);
  });

  it("REFUNDED/LOST se detienen; sin closedAt no rinde", () => {
    const later = new Date(SEALED_AT.getTime() + 60 * DAY);
    expect(estimateYield(c("LOST", { closedAt: new Date(SEALED_AT.getTime() + 30 * DAY) }), 500, later).accrued).toBe(
      "410958904",
    );
    expect(estimateYield(c("REFUNDED"), 500, later).accrued).toBe("0");
    expect(estimateYield(c("REFUNDED", { sealedAt: null }), 500, later)).toMatchObject({ accrued: "0", since: null });
  });
});
