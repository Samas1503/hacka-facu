import { describe, expect, it } from "vitest";

import type { ChainVerifier, VerifiedEvent } from "@/server/chain/ports";
import { AppError } from "@/server/errors";
import { MemoryAuditLog } from "@/server/ports/memory/audit";
import { InMemoryConsortiaStore } from "@/server/ports/memory/consortia";
import type { TxLogStatus } from "@/server/ports/consortia";
import { TxConfirmationService } from "./tx-confirmation.service";

const SIGNATURE = "5EnE1FYhzAn59zVb3SDgjbBoBZxhGqVprQqixhU5nAFGXSZTgwDyUozNcHmMYVPo6k87NTbwtfWmFKtSaixe6XxV";
const ACTOR = { userId: "user-1", wallet: "member-wallet" };

function verifiedEvent(): VerifiedEvent {
  return {
    kind: "CREATE_CONSORTIUM",
    signature: SIGNATURE,
    slot: BigInt(123),
    blockTime: 456,
    accounts: {
      consortium: "consortium-pda",
      fundVault: "fund-vault",
    },
    data: {},
  };
}

function verifierReturning(event: VerifiedEvent, calls: string[]): ChainVerifier {
  return {
    verify: async (signature) => {
      calls.push(signature);
      return event;
    },
  };
}

async function seedTx(
  store: InMemoryConsortiaStore,
  status: TxLogStatus,
): Promise<void> {
  await store.insertTx({
    signature: SIGNATURE,
    kind: "CREATE_CONSORTIUM",
    entityType: "consortium",
    entityId: "consortium-id",
    actorUserId: ACTOR.userId,
    slot: status === "CONFIRMED" ? BigInt(123) : null,
    status,
    event: status === "CONFIRMED" ? { accounts: {} } : { error: "verificación anterior inválida" },
  });
}

describe("TxConfirmationService idempotencia y retries", () => {
  it("devuelve ALREADY_CONFIRMED sin reverificar solo cuando la fila existente está CONFIRMED", async () => {
    const store = new InMemoryConsortiaStore();
    await seedTx(store, "CONFIRMED");
    const calls: string[] = [];
    const service = new TxConfirmationService(
      store,
      verifierReturning(verifiedEvent(), calls),
      new MemoryAuditLog(),
    );

    const response = await service.confirm(
      { signature: SIGNATURE, kind: "CREATE_CONSORTIUM", entityId: "consortium-id" },
      ACTOR,
    );

    expect(response.status).toBe("ALREADY_CONFIRMED");
    expect(calls).toHaveLength(0);
  });

  it.each(["MISMATCH", "FAILED"] as const)(
    "reintenta una fila %s y la reemplaza por CONFIRMED cuando la cadena verifica",
    async (status) => {
      const store = new InMemoryConsortiaStore();
      await seedTx(store, status);
      const calls: string[] = [];
      const service = new TxConfirmationService(
        store,
        verifierReturning(verifiedEvent(), calls),
        new MemoryAuditLog(),
      );

      const response = await service.confirm(
        { signature: SIGNATURE, kind: "CREATE_CONSORTIUM", entityId: "consortium-id" },
        ACTOR,
      );

      expect(response.status).toBe("CONFIRMED");
      expect(response.slot).toBe("123");
      expect(calls).toEqual([SIGNATURE]);
      expect((await store.findTxBySignature(SIGNATURE))?.status).toBe("CONFIRMED");
    },
  );

  it("si el retry vuelve a fallar actualiza la fila MISMATCH en lugar de chocar por unique/salvar un falso estado", async () => {
    const store = new InMemoryConsortiaStore();
    await seedTx(store, "MISMATCH");
    const calls: string[] = [];
    const verifier: ChainVerifier = {
      verify: async (signature) => {
        calls.push(signature);
        throw new AppError("CHAIN_MISMATCH", "sigue sin coincidir", 422);
      },
    };
    const service = new TxConfirmationService(store, verifier, new MemoryAuditLog());

    await expect(
      service.confirm(
        { signature: SIGNATURE, kind: "CREATE_CONSORTIUM", entityId: "consortium-id" },
        ACTOR,
      ),
    ).rejects.toMatchObject({ code: "CHAIN_MISMATCH" });

    expect(calls).toEqual([SIGNATURE]);
    expect((await store.findTxBySignature(SIGNATURE))?.status).toBe("MISMATCH");
  });

  it("persiste el evento decodificado con bigint convertidos a string (tx_log es JSONB)", async () => {
    const store = new InMemoryConsortiaStore();
    const event: VerifiedEvent = {
      ...verifiedEvent(),
      data: {
        amount: BigInt(10_000_000),
        deadlineTs: BigInt(1_800_000_000),
        shares: [{ wallet: "w1", amount: BigInt(5_000) }],
        label: "CERT-001",
      },
    };
    const service = new TxConfirmationService(
      store,
      verifierReturning(event, []),
      new MemoryAuditLog(),
    );

    const response = await service.confirm(
      { signature: SIGNATURE, kind: "CREATE_CONSORTIUM", entityId: "consortium-id" },
      ACTOR,
    );
    expect(response.status).toBe("CONFIRMED");

    const stored = await store.findTxBySignature(SIGNATURE);
    // JSONB serializa con JSON.stringify: un bigint suelto rompía con
    // "Do not know how to serialize a BigInt" (500 en /api/tx/confirm).
    expect(() => JSON.stringify(stored?.event)).not.toThrow();
    const roundTripped = JSON.parse(JSON.stringify(stored?.event)) as {
      data: Record<string, unknown>;
    };
    expect(roundTripped.data).toEqual({
      amount: "10000000",
      deadlineTs: "1800000000",
      shares: [{ wallet: "w1", amount: "5000" }],
      label: "CERT-001",
    });
  });
});
