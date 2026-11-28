import { describe, expect, it } from "vitest";

import { computeSplit, PLATFORM_FEE_BPS } from "./split";

const USDC = (n: number | string) => BigInt(Math.round(Number(n) * 1_000_000));
const members = [
  { shareBps: 4500, position: 0 },
  { shareBps: 3500, position: 1 },
  { shareBps: 2000, position: 2 },
];

describe("computeSplit (contratos.md §4)", () => {
  it("50.000 USDC con fee 50 bps → 250 fee y 45/35/20 exactos", () => {
    const r = computeSplit({ amount: USDC(50_000), feeBps: PLATFORM_FEE_BPS, members });
    expect(r.fee).toBe(USDC(250));
    expect(r.reserve).toBe(BigInt(0));
    expect(r.distributable).toBe(USDC(49_750));
    expect(r.shares).toEqual([USDC(22_387.5), USDC(17_412.5), USDC(9_950)]);
    expect(r.fee + r.reserve + r.shares.reduce((a, b) => a + b)).toBe(USDC(50_000));
  });

  it("cascada: reserva 1000 bps → 250 / 4.975 / 44.775", () => {
    const r = computeSplit({
      amount: USDC(50_000),
      feeBps: 50,
      reserveBps: 1000,
      members,
    });
    expect(r.fee).toBe(USDC(250));
    expect(r.reserve).toBe(USDC(4_975));
    expect(r.distributable).toBe(USDC(44_775));
    expect(r.shares).toEqual([USDC(20_148.75), USDC(15_671.25), USDC(8_955)]);
  });

  it("montos impares cuadran exacto (remanente al último por position)", () => {
    for (const amount of [BigInt(1), BigInt(7), BigInt(999_999), BigInt(123_456_789_013)]) {
      const r = computeSplit({ amount, feeBps: 50, reserveBps: 1234, members });
      const total = r.fee + r.reserve + r.shares.reduce((a, b) => a + b);
      expect(total).toBe(amount);
      expect(r.shares.every((s) => s >= BigInt(0))).toBe(true);
    }
    const r = computeSplit({ amount: BigInt(1001), feeBps: 0, members });
    // 1001 * 4500/10000 = 450, *3500/10000 = 350, último = 1001 - 800 = 201
    expect(r.shares).toEqual([BigInt(450), BigInt(350), BigInt(201)]);
  });

  it("el remanente va al de mayor position aunque venga desordenado", () => {
    const shuffled = [
      { shareBps: 2000, position: 2 },
      { shareBps: 4500, position: 0 },
      { shareBps: 3500, position: 1 },
    ];
    const r = computeSplit({ amount: BigInt(1001), feeBps: 0, members: shuffled });
    expect(r.shares).toEqual([BigInt(201), BigInt(450), BigInt(350)]);
  });

  it("reserveBps=0 es igual que sin cascada", () => {
    const a = computeSplit({ amount: BigInt(98_765_431), feeBps: 50, members });
    const b = computeSplit({ amount: BigInt(98_765_431), feeBps: 50, reserveBps: 0, members });
    expect(b).toEqual(a);
  });

  it("valida entradas", () => {
    expect(() => computeSplit({ amount: BigInt(0), feeBps: 50, members })).toThrow();
    expect(() =>
      computeSplit({ amount: BigInt(10), feeBps: 50, members: members.slice(0, 2) }),
    ).toThrow(/Σ shareBps/);
    expect(() =>
      computeSplit({ amount: BigInt(10), feeBps: 50, reserveBps: 3001, members }),
    ).toThrow();
  });
});
