import { generateKeyPairSigner } from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  CONSORTIUM_BUILDER_ERROR__INVALID_SHARES,
  ConsortiumBuilderEvent,
  ConsortiumStatus,
  PROGRAM_ID,
  consortiumErrorLabel,
  consortiumStatusLabel,
  decodeConsortiumBuilderEventCpi,
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findFundVaultPda,
  findPaymentReceiptPda,
  findReserveVaultPda,
  getPaymentDistributedEventEncoder,
  getSetOutcomeInstruction,
  identifyConsortiumBuilderEvent,
  parsePaymentDistributedEvent,
} from "./index";

describe("PDA helpers", () => {
  const authority = PROGRAM_ID;
  const creator = PROGRAM_ID;
  const consortiumId = 42;

  it("derives the config and attestation PDAs documented by the Anchor program", async () => {
    expect((await findConfigPda())[0]).toBe("8Eyhm9pL2RCthUVFuPS3TRgFZSwofN8LwCR1JSyzLWtj");
    expect((await findAttestationPda(authority))[0]).toBe("HyKU74mJftrUVLtqcPYYYciMJHn5F2yUs1HVUMNcjyhL");
  });

  it("derives consortium, vault and receipt PDAs with the exact seed order", async () => {
    const [consortium] = await findConsortiumPda(creator, consortiumId);
    expect(consortium).toBe("5YLGdQvRKjRzZvmYMu3grYXUFK5A3XZxMuqeAEdU2pqw");
    expect((await findFundVaultPda(consortium))[0]).toBe("4dBCApAGUP527s2Jv9zQdasAdJ7TkJQheFQEQTmVes72");
    expect((await findReserveVaultPda(consortium))[0]).toBe("CjvvfPd8v2FwNfVeTddt8u3nEUBKpMarY36FVrjcfwGP");
    expect((await findPaymentReceiptPda(consortium, new Uint8Array(32).fill(9)))[0]).toBe(
      "DQqPghU2istfrpPAk6buzYvpEDWKhr6g5VRVrLndo5Bf",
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
    expect((await findEventAuthorityPda())[0]).toBe("FUsoSakHabBZnZoZpmc5GrvbvvzTkCfoNFcp3qBjcwtF");
  });

  it("strips the Anchor CPI event tag before using generated decoders", async () => {
    const { EVENT_IX_TAG_LE, stripEventCpiTag } = await import("./index");
    const payload = new Uint8Array([1, 2, 3]);
    expect(Array.from(stripEventCpiTag(new Uint8Array([...EVENT_IX_TAG_LE, ...payload])))).toEqual([1, 2, 3]);
    expect(() => stripEventCpiTag(payload)).toThrow("emit_cpi");
  });

  it("identifies and decodes a PaymentDistributed event from an emit_cpi inner instruction payload", async () => {
    const { EVENT_IX_TAG_LE, stripEventCpiTag } = await import("./index");
    const referenceHash = new Uint8Array(32).fill(9);
    const encoded = getPaymentDistributedEventEncoder().encode({
      consortium: PROGRAM_ID,
      referenceHash,
      amount: 50_000n,
      fee: 250n,
      reserve: 4_975n,
      shares: [20_148n, 15_671n, 8_956n],
      timestamp: 1_234n,
    });
    const innerInstructionData = new Uint8Array([...EVENT_IX_TAG_LE, ...encoded]);
    const eventPayload = stripEventCpiTag(innerInstructionData);

    expect(identifyConsortiumBuilderEvent(eventPayload)).toBe(ConsortiumBuilderEvent.PaymentDistributed);
    const event = parsePaymentDistributedEvent(eventPayload);
    expect(event.amount).toBe(50_000n);
    expect(event.fee).toBe(250n);
    expect(event.reserve).toBe(4_975n);
    expect(event.shares).toEqual([20_148n, 15_671n, 8_956n]);

    const decoded = decodeConsortiumBuilderEventCpi(innerInstructionData);
    expect(decoded.kind).toBe(ConsortiumBuilderEvent.PaymentDistributed);
    if (decoded.kind !== ConsortiumBuilderEvent.PaymentDistributed) {
      throw new Error("unexpected event kind");
    }
    expect(decoded.data.referenceHash).toEqual(referenceHash);
    expect(decoded.data.shares).toEqual([20_148n, 15_671n, 8_956n]);
  });

  it("builds a generated instruction with signer, PDA and event CPI accounts", async () => {
    const { findEventAuthorityPda } = await import("./index");
    const representative = await generateKeyPairSigner();
    const instruction = getSetOutcomeInstruction({
      representative,
      consortium: PROGRAM_ID,
      eventAuthority: await findEventAuthorityPda(),
      program: PROGRAM_ID,
      awarded: true,
    });

    expect(instruction.programAddress).toBe(PROGRAM_ID);
    expect(instruction.accounts).toHaveLength(4);
    expect(instruction.accounts[0]?.address).toBe(representative.address);
    expect(Array.from(instruction.data.slice(8, 9))).toEqual([1]);
  });

  it("appends ordered remaining accounts with the requested writability", async () => {
    const { withOrderedRemainingAccounts, PROGRAM_ID } = await import("./index");
    const instruction = { programAddress: PROGRAM_ID, accounts: [], data: new Uint8Array() };
    const result = withOrderedRemainingAccounts(instruction, [PROGRAM_ID], { writable: false });
    expect(result.accounts).toHaveLength(1);
    expect((result.accounts as { address: string }[])[0]?.address).toBe(PROGRAM_ID);
  });
});
