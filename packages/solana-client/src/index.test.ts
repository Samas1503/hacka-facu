import { describe, expect, it } from "vitest";
import {
  CONSORTIUM_BUILDER_ERROR__INVALID_SHARES,
  ConsortiumStatus,
  PROGRAM_ID,
  consortiumErrorLabel,
  consortiumStatusLabel,
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findFundVaultPda,
  findPaymentReceiptPda,
  findReserveVaultPda,
  identifyConsortiumBuilderEvent,
  parsePaymentDistributedEvent,
} from "./index";

describe("PDA helpers", () => {
  const authority = PROGRAM_ID;
  const creator = PROGRAM_ID;
  const consortiumId = 42;

  it("derives the config and attestation PDAs documented by the Anchor program", async () => {
    expect((await findConfigPda())[0]).toBe("FWgqZWtXg8hJEBP59r4q1Zz7oiEThUSF3PDETsoZ3W1C");
    expect((await findAttestationPda(authority))[0]).toBe("6GHqSAyD6nbfN69nAdG3i6BGWYUs3rjuUuosKfU1nEMV");
  });

  it("derives consortium, vault and receipt PDAs with the exact seed order", async () => {
    const [consortium] = await findConsortiumPda(creator, consortiumId);
    expect(consortium).toBe("E4U4mgayE28V4LKcSaLwnLsXX4RCF5rrEhwVWcvoVjvb");
    expect((await findFundVaultPda(consortium))[0]).toBe("5t4zrSp1hSRwbSj6xad3gqJjpbkpbzf55ZtoMYqzTBRk");
    expect((await findReserveVaultPda(consortium))[0]).toBe("DE67v16BxuuGQD3jsGfsmWnkfRr9Xc97thspx2QTa7K5");
    expect((await findPaymentReceiptPda(consortium, new Uint8Array(32).fill(9)))[0]).toBe(
      "Gd5syCm6iJ5mWAnkJnPpFZef7i2J2WexJkKrbwcDjmB3",
    );
  });
});

describe("labels and generated event decoders", () => {
  it("exposes Spanish state and error labels", () => {
    expect(consortiumStatusLabel(ConsortiumStatus.Open)).toBe("Abierto");
    expect(consortiumStatusLabel(ConsortiumStatus.Sealed)).toBe("Sellado");
    expect(consortiumStatusLabel(ConsortiumStatus.Awarded)).toBe("Adjudicado");
    expect(consortiumStatusLabel(ConsortiumStatus.Lost)).toBe("No adjudicado");
    expect(consortiumStatusLabel(ConsortiumStatus.Refunded)).toBe("Reembolsado");
    expect(consortiumStatusLabel(ConsortiumStatus.Closed)).toBe("Cerrado");
    expect(consortiumErrorLabel(CONSORTIUM_BUILDER_ERROR__INVALID_SHARES)).toBe("Shares inválidos");
  });

  it("exposes generated CPI event decoders", () => {
    expect(typeof parsePaymentDistributedEvent).toBe("function");
    expect(typeof identifyConsortiumBuilderEvent).toBe("function");
  });
});

describe("event CPI and instruction helpers", () => {
  it("derives the event authority PDA", async () => {
    const { findEventAuthorityPda } = await import("./index");
    expect((await findEventAuthorityPda())[0]).toBe("8PVHq34dRYvbDBDyf7tRcWBPy6RwgBJDPRaAm3qcRsJw");
  });

  it("strips the Anchor CPI event tag before using generated decoders", async () => {
    const { EVENT_IX_TAG_LE, stripEventCpiTag } = await import("./index");
    const payload = new Uint8Array([1, 2, 3]);
    expect(Array.from(stripEventCpiTag(new Uint8Array([...EVENT_IX_TAG_LE, ...payload])))).toEqual([1, 2, 3]);
    expect(() => stripEventCpiTag(payload)).toThrow("emit_cpi");
  });

  it("appends ordered remaining accounts with the requested writability", async () => {
    const { withOrderedRemainingAccounts, PROGRAM_ID } = await import("./index");
    const instruction = { programAddress: PROGRAM_ID, accounts: [], data: new Uint8Array() };
    const result = withOrderedRemainingAccounts(instruction, [PROGRAM_ID], { writable: false });
    expect(result.accounts).toHaveLength(1);
    expect((result.accounts as { address: string }[])[0]?.address).toBe(PROGRAM_ID);
  });
});
