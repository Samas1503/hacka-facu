import "server-only";

import type {
  ChainVerifier,
  TxKind as ChainTxKind,
  VerifiedEvent,
} from "@/server/chain/ports";
import { AppError } from "@/server/errors";
import type { AuditLog } from "@/server/ports/audit";
import type { ConsortiaStore } from "@/server/ports/consortia";
import type { ConfirmTxResponse } from "@hacka/shared/api/tx";
import type { TxKind } from "@hacka/shared/domain";
import { jsonSafe } from "@hacka/shared/json-safe";

export type ConfirmActor = {
  userId: string;
  wallet: string;
};

export type TxHandlerContext = {
  event: VerifiedEvent;
  entityId: string;
  actor: ConfirmActor;
  store: ConsortiaStore;
};

export type TxHandler = (ctx: TxHandlerContext) => Promise<void>;

/**
 * Cómo interpretar `entityId` para un kind. Default: es un consorcio
 * (`store.findById(entityId).consortiumPda`, `entityType: "consortium"`).
 * Ej. DISTRIBUTE_PAYMENT: entityId = paymentId → consorcio del pago.
 */
export type TxEntityResolver = {
  entityType: string;
  /** PDA del consorcio esperado en la tx (undefined = no se valida). */
  resolveConsortiumPda: (entityId: string) => Promise<string | undefined>;
};

/**
 * Confirma txs on-chain e idempotencia vía tx_log (clases.md §2 / checkeo-datos §3).
 * Handlers de ATTEST / DISTRIBUTE_PAYMENT se registran desde otros issues.
 */
export class TxConfirmationService {
  private readonly handlers = new Map<TxKind, TxHandler>();
  private readonly resolvers = new Map<TxKind, TxEntityResolver>();

  constructor(
    private readonly store: ConsortiaStore,
    private readonly verifier: ChainVerifier,
    private readonly audit: AuditLog,
  ) {
    this.registerBuiltins();
  }

  registerTxHandler(
    kind: TxKind,
    fn: TxHandler,
    resolver?: TxEntityResolver,
  ): void {
    this.handlers.set(kind, fn);
    if (resolver) this.resolvers.set(kind, resolver);
    else this.resolvers.delete(kind);
  }

  private resolverFor(kind: TxKind): TxEntityResolver {
    return (
      this.resolvers.get(kind) ?? {
        entityType: "consortium",
        resolveConsortiumPda: async (id) =>
          (await this.store.findById(id))?.consortiumPda ?? undefined,
      }
    );
  }

  async confirm(
    input: { signature: string; kind: TxKind; entityId: string },
    actor: ConfirmActor,
  ): Promise<ConfirmTxResponse> {
    const existing = await this.store.findTxBySignature(input.signature);
    if (existing?.status === "CONFIRMED") {
      return {
        signature: existing.signature,
        kind: existing.kind,
        entityId: existing.entityId,
        status: "ALREADY_CONFIRMED",
        slot: (existing.slot ?? BigInt(0)).toString(),
        blockTime: existing.verifiedAt.toISOString(),
        accounts:
          existing.event &&
          typeof existing.event === "object" &&
          existing.event !== null &&
          "accounts" in existing.event
            ? (existing.event as { accounts?: Record<string, string> }).accounts
            : undefined,
      };
    }

    const resolver = this.resolverFor(input.kind);
    const entityType = resolver.entityType;
    const expectedEntity = {
      consortiumPda: await resolver.resolveConsortiumPda(input.entityId),
      signer: actor.wallet,
    };

    let event: VerifiedEvent;
    try {
      event = await this.verifier.verify(input.signature, {
        kind: input.kind as ChainTxKind,
        entity: expectedEntity,
      });
    } catch (err) {
      if (err instanceof AppError && err.code === "CHAIN_MISMATCH") {
        await this.store.upsertTx({
          signature: input.signature,
          kind: input.kind,
          entityType,
          entityId: input.entityId,
          actorUserId: actor.userId,
          slot: null,
          status: "MISMATCH",
          event: { error: err.message, details: err.details },
        });
        throw err;
      }
      throw err;
    }

    const handler = this.handlers.get(input.kind);
    if (!handler) {
      throw new AppError(
        "VALIDATION",
        `No hay handler para kind ${input.kind}`,
      );
    }

    await handler({
      event,
      entityId: input.entityId,
      actor,
      store: this.store,
    });

    await this.store.upsertTx({
      signature: input.signature,
      kind: input.kind,
      entityType,
      entityId: input.entityId,
      actorUserId: actor.userId,
      slot: event.slot,
      status: "CONFIRMED",
      event: {
        kind: event.kind,
        accounts: event.accounts,
        // El evento decodificado trae bigint (montos u64/u128, timestamps);
        // tx_log es JSONB y fallaría con "Do not know how to serialize a BigInt".
        data: jsonSafe(event.data),
        blockTime: event.blockTime,
      },
    });

    await this.audit.log({
      action: "TX_CONFIRMED",
      actorId: actor.userId,
      actorWallet: actor.wallet,
      entityType,
      entityId: input.entityId,
      metadata: { kind: input.kind, signature: input.signature },
    });

    return {
      signature: input.signature,
      kind: input.kind,
      entityId: input.entityId,
      status: "CONFIRMED",
      slot: event.slot.toString(),
      blockTime: new Date(event.blockTime * 1000).toISOString(),
      accounts: event.accounts,
    };
  }

  private registerBuiltins(): void {
    this.registerTxHandler("CREATE_CONSORTIUM", async ({ event, entityId, store }) => {
      const pda =
        (event.accounts.consortium as string | undefined) ??
        (event.accounts.consortiumPda as string | undefined);
      const vault = event.accounts.fundVault as string | undefined;
      await store.update(entityId, {
        status: "OPEN",
        consortiumPda: pda,
        fundVault: vault,
        createTx: event.signature,
      });
    });

    this.registerTxHandler("SIGN_AND_FUND", async ({ event, entityId, store, actor }) => {
      const members = await store.listMembers(entityId);
      const member =
        members.find((m) => m.memberWallet === actor.wallet) ??
        members.find(
          (m) => m.memberWallet === (event.accounts.member as string | undefined),
        );
      if (!member) {
        throw new AppError("VALIDATION", "Miembro no encontrado para SIGN_AND_FUND");
      }
      await store.updateMember(entityId, member.companyId, {
        signedAt: new Date(event.blockTime * 1000),
        signTx: event.signature,
        deposited: member.fundAmount,
      });
      const refreshed = await store.listMembers(entityId);
      if (refreshed.every((m) => m.signedAt != null)) {
        await store.setStatus(entityId, "SEALED");
      }
    });

    this.registerTxHandler("WITHDRAW", async ({ event, entityId, store, actor }) => {
      const members = await store.listMembers(entityId);
      const member = members.find((m) => m.memberWallet === actor.wallet);
      if (!member) {
        throw new AppError("VALIDATION", "Miembro no encontrado para WITHDRAW");
      }
      await store.updateMember(entityId, member.companyId, {
        signedAt: null,
        signTx: null,
        deposited: BigInt(0),
        refundedAt: new Date(event.blockTime * 1000),
        refundTx: event.signature,
      });
    });

    this.registerTxHandler("REFUND_EXPIRED", async ({ event, entityId, store }) => {
      const members = await store.listMembers(entityId);
      for (const m of members) {
        if (m.deposited > BigInt(0)) {
          await store.updateMember(entityId, m.companyId, {
            deposited: BigInt(0),
            refundedAt: new Date(event.blockTime * 1000),
            refundTx: event.signature,
          });
        }
      }
      await store.setStatus(entityId, "REFUNDED");
    });

    this.registerTxHandler("SET_OUTCOME", async ({ event, entityId, store }) => {
      const awarded = Boolean(event.data.awarded);
      await store.update(entityId, {
        status: awarded ? "AWARDED" : "LOST",
        outcomeTx: event.signature,
      });
    });

    this.registerTxHandler("RELEASE_FUND", async ({ entityId, store }) => {
      await store.setStatus(entityId, "CLOSED");
    });
  }
}
