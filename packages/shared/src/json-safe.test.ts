import { describe, expect, it } from "vitest";

import { jsonSafe } from "./json-safe";

describe("jsonSafe", () => {
  it("convierte bigint a string en cualquier nivel de anidamiento", () => {
    const input = {
      amount: BigInt(10_000_000),
      label: "CERT-001",
      nested: {
        deadlineTs: BigInt(1_800_000_000),
        shares: [{ amount: BigInt(5_000), bps: 2500 }, { amount: BigInt(0) }],
      },
      list: [BigInt(1), "dos", [BigInt(3)]],
    };

    const out = jsonSafe(input);

    expect(out).toEqual({
      amount: "10000000",
      label: "CERT-001",
      nested: {
        deadlineTs: "1800000000",
        shares: [{ amount: "5000", bps: 2500 }, { amount: "0" }],
      },
      list: ["1", "dos", ["3"]],
    });
    // La salida es serializable por JSON.stringify sin lanzar (caso tx_log).
    expect(() => JSON.stringify(out)).not.toThrow();
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
  });

  it("deja pasar primitivos, null y undefined sin tocarlos", () => {
    expect(jsonSafe(null)).toBeNull();
    expect(jsonSafe(undefined)).toBeUndefined();
    expect(jsonSafe("texto")).toBe("texto");
    expect(jsonSafe(42)).toBe(42);
    expect(jsonSafe(true)).toBe(true);
  });

  it("no muta el objeto original", () => {
    const input = { amount: BigInt(7), nested: { id: BigInt(9) } };
    jsonSafe(input);
    expect(typeof input.amount).toBe("bigint");
    expect(typeof input.nested.id).toBe("bigint");
  });

  it("un bigint suelto devuelve string", () => {
    expect(jsonSafe(BigInt(123))).toBe("123");
  });
});
