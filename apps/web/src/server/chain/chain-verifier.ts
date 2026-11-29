import "server-only";

import {
  ConsortiumBuilderEvent,
  ConsortiumBuilderInstruction,
  decodeConsortiumBuilderEventCpi,
  findAttestationPda,
  findConfigPda,
  findEventAuthorityPda,
  findFundVaultPda,
  findReserveVaultPda,
  identifyConsortiumBuilderInstruction,
  parseAttestCompanyInstruction,
  parseCreateConsortiumInstruction,
  parseDistributePaymentInstruction,
  parsePayExpenseInstruction,
  parseRefreshAttestationInstruction,
  parseRefundIfExpiredInstruction,
  parseReleaseFundInstruction,
  parseRevokeAttestationInstruction,
  parseSetOutcomeInstruction,
  parseSignAndFundInstruction,
  parseWithdrawBeforeSealInstruction,
} from "@hacka/solana-client";
import {
  AccountRole,
  address,
  decodeTransactionFromRpcResponse,
  getSignatureFromTransaction,
  signature as toSignature,
  walkInstructions,
  type Address,
  type Instruction,
} from "@solana/kit";

import { AppError } from "@/server/errors";
import type {
  ChainVerifier,
  TxKind,
  VerifiedEvent,
  VerifyExpected,
} from "./ports";
import type { SolanaRpcClient } from "./rpc";

const INSTRUCTION_BY_KIND: Record<TxKind, ConsortiumBuilderInstruction> = {
  CREATE_CONSORTIUM: ConsortiumBuilderInstruction.CreateConsortium,
  SIGN_AND_FUND: ConsortiumBuilderInstruction.SignAndFund,
  WITHDRAW: ConsortiumBuilderInstruction.WithdrawBeforeSeal,
  REFUND_EXPIRED: ConsortiumBuilderInstruction.RefundIfExpired,
  SET_OUTCOME: ConsortiumBuilderInstruction.SetOutcome,
  RELEASE_FUND: ConsortiumBuilderInstruction.ReleaseFund,
  DISTRIBUTE_PAYMENT: ConsortiumBuilderInstruction.DistributePayment,
  PAY_EXPENSE: ConsortiumBuilderInstruction.PayExpense,
  ATTEST: ConsortiumBuilderInstruction.AttestCompany,
  REFRESH_ATTEST: ConsortiumBuilderInstruction.RefreshAttestation,
  REVOKE_ATTEST: ConsortiumBuilderInstruction.RevokeAttestation,
};

const EVENT_BY_KIND: Record<TxKind, ConsortiumBuilderEvent> = {
  CREATE_CONSORTIUM: ConsortiumBuilderEvent.ConsortiumCreated,
  SIGN_AND_FUND: ConsortiumBuilderEvent.MemberFunded,
  WITHDRAW: ConsortiumBuilderEvent.MemberWithdrew,
  REFUND_EXPIRED: ConsortiumBuilderEvent.ConsortiumRefunded,
  SET_OUTCOME: ConsortiumBuilderEvent.OutcomeSet,
  RELEASE_FUND: ConsortiumBuilderEvent.FundReleased,
  DISTRIBUTE_PAYMENT: ConsortiumBuilderEvent.PaymentDistributed,
  PAY_EXPENSE: ConsortiumBuilderEvent.ExpensePaid,
  ATTEST: ConsortiumBuilderEvent.CompanyAttested,
  REFRESH_ATTEST: ConsortiumBuilderEvent.AttestationRefreshed,
  REVOKE_ATTEST: ConsortiumBuilderEvent.AttestationRevoked,
};

type ParsedInstruction = {
  accounts: Record<string, unknown>;
  data: Record<string, unknown>;
};

function mismatch(message: string, details?: Record<string, unknown>): never {
  throw new AppError("CHAIN_MISMATCH", message, 422, details);
}

function metaAddress(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "address" in value) {
    const candidate = (value as { address: unknown }).address;
    return typeof candidate === "string" ? candidate : null;
  }
  return null;
}

function isSignerMeta(value: unknown): boolean {
  return Boolean(
    value &&
      typeof value === "object" &&
      "role" in value &&
      typeof (value as { role?: unknown }).role === "number" &&
      ((value as { role: number }).role & AccountRole.READONLY_SIGNER) !== 0,
  );
}

function flattenAccounts(input: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (!Array.isArray(value)) {
      const flattened = metaAddress(value);
      if (flattened) out[key] = flattened;
    }
  }
  if (typeof out.consortium === "string") out.consortiumPda = out.consortium;
  return out;
}

/**
 * ChainVerifier real. No confía en logs ni payloads parseados por el RPC:
 * decodifica el wire transaction, discrimina la instrucción Anchor y lee los
 * eventos `emit_cpi!` desde inner instructions (checkeo §3, pasos 1-7).
 */
export class SolanaChainVerifier implements ChainVerifier {
  constructor(
    private readonly rpc: SolanaRpcClient,
    private readonly programId: Address,
  ) {}

  async verify(sig: string, expected: VerifyExpected): Promise<VerifiedEvent> {
    // 1) Confirmación + éxito. `confirmed` evita aceptar procesed-only.
    const txResponse = await this.rpc.read((rpc) =>
      rpc
        .getTransaction(toSignature(sig), {
          commitment: "confirmed",
          encoding: "base64",
          maxSupportedTransactionVersion: 1,
        })
        .send(),
    );
    if (!txResponse) {
      throw new AppError("NOT_FOUND", "Transacción no encontrada o aún no confirmada", 404, {
        signature: sig,
      });
    }
    if (txResponse.meta?.err) {
      mismatch("La transacción falló on-chain", { signature: sig, err: txResponse.meta.err });
    }
    if (!txResponse.meta) {
      mismatch("La transacción no tiene metadata RPC completa", { signature: sig });
    }

    // 2) Wire transaction + signature. No usamos `jsonParsed`.
    let decoded;
    try {
      decoded = decodeTransactionFromRpcResponse(txResponse);
    } catch (cause) {
      mismatch("No se pudo decodificar el wire transaction", {
        signature: sig,
        cause: cause instanceof Error ? cause.message : String(cause),
      });
    }
    if (decoded.transaction) {
      try {
        if (getSignatureFromTransaction(decoded.transaction) !== sig) {
          mismatch("La primera firma del wire transaction no coincide con la signature consultada", {
            signature: sig,
          });
        }
      } catch (error) {
        if (error instanceof AppError) throw error;
        mismatch("El wire transaction no tiene una primera firma válida", { signature: sig });
      }
    }

    // 3-5) Instrucción business del programa, discriminador y cuentas/args.
    const traced = walkInstructions({
      compiledMessage: decoded.compiledMessage,
      loadedAddresses: decoded.loadedAddresses,
      meta: txResponse.meta,
    });
    const outer = traced.filter((ix) => ix.trace.kind === "outer");
    const business = outer.filter((ix) => {
      if (ix.programAddress !== this.programId || !ix.data) return false;
      try {
        identifyConsortiumBuilderInstruction(ix.data!);
        return true;
      } catch {
        return false;
      }
    });
    const expectedInstruction = INSTRUCTION_BY_KIND[expected.kind];
    if (business.length !== 1) {
      mismatch("La transacción no contiene exactamente una instrucción business del programa", {
        signature: sig,
        count: business.length,
      });
    }
    const ix = business[0]!;
    if (identifyConsortiumBuilderInstruction(ix.data!) !== expectedInstruction) {
      mismatch("Discriminator de instrucción inesperado", {
        signature: sig,
        expectedKind: expected.kind,
      });
    }
    const parsed = this.parseInstruction(ix, expectedInstruction);
    const accounts = flattenAccounts(parsed.accounts);

    // 6) Evento emit_cpi: solo inner instructions, tag Anchor + discriminador.
    const events = [];
    for (const inner of traced.filter((candidate) => candidate.trace.kind === "inner")) {
      if (!inner.data || inner.programAddress !== this.programId) continue;
      try {
        events.push(decodeConsortiumBuilderEventCpi(inner.data));
      } catch {
        // Otras CPIs del programa no son eventos; se ignoran deliberadamente.
      }
    }
    const eventKind = EVENT_BY_KIND[expected.kind];
    const matchingEvents = events.filter((event) => event.kind === eventKind);
    if (matchingEvents.length !== 1) {
      mismatch("No se encontró exactamente un evento Anchor esperado", {
        signature: sig,
        expectedEvent: ConsortiumBuilderEvent[eventKind],
        decodedEvents: events.map((event) => ConsortiumBuilderEvent[event.kind]),
      });
    }
    const event = matchingEvents[0]!;

    // 7) Validaciones semánticas mínimas: signer, PDAs y hashes referenciales.
    await this.validateSemanticExpectations(expected, accounts, parsed, event.data);

    return {
      signature: sig,
      kind: expected.kind,
      slot: txResponse.slot,
      blockTime: txResponse.blockTime == null ? 0 : Number(txResponse.blockTime),
      accounts,
      data: event.data as unknown as Record<string, unknown>,
    };
  }

  private parseInstruction(
    ix: Instruction,
    kind: ConsortiumBuilderInstruction,
  ): ParsedInstruction {
    const typed = ix as never;
    switch (kind) {
      case ConsortiumBuilderInstruction.AttestCompany:
        return parseAttestCompanyInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.CreateConsortium:
        return parseCreateConsortiumInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.DistributePayment:
        return parseDistributePaymentInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.PayExpense:
        return parsePayExpenseInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.RefreshAttestation:
        return parseRefreshAttestationInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.RefundIfExpired:
        return parseRefundIfExpiredInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.ReleaseFund:
        return parseReleaseFundInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.RevokeAttestation:
        return parseRevokeAttestationInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.SetOutcome:
        return parseSetOutcomeInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.SignAndFund:
        return parseSignAndFundInstruction(typed) as ParsedInstruction;
      case ConsortiumBuilderInstruction.WithdrawBeforeSeal:
        return parseWithdrawBeforeSealInstruction(typed) as ParsedInstruction;
      default:
        mismatch("Instrucción no soportada por el verifier", { kind });
    }
  }

  private async validateSemanticExpectations(
    expected: VerifyExpected,
    accounts: Record<string, unknown>,
    parsed: ParsedInstruction,
    eventData: unknown,
  ): Promise<void> {
    const eventRecord = eventData as Record<string, unknown>;
    const signerKey =
      expected.kind === "ATTEST" ||
      expected.kind === "REFRESH_ATTEST" ||
      expected.kind === "REVOKE_ATTEST"
        ? "attester"
        : expected.kind === "CREATE_CONSORTIUM"
          ? "creator"
          : expected.kind === "SET_OUTCOME" || expected.kind === "PAY_EXPENSE"
            ? "representative"
            : expected.kind === "REFUND_EXPIRED" || expected.kind === "RELEASE_FUND"
              ? "executor"
              : expected.kind === "DISTRIBUTE_PAYMENT"
                ? "payer"
                : "member";
    const signerAccount = parsed.accounts[signerKey];
    if (!isSignerMeta(signerAccount)) {
      mismatch("La cuenta actor principal no firmó la transacción", { signerKey });
    }
    if (expected.entity.signer && metaAddress(signerAccount) !== expected.entity.signer) {
      mismatch("Signer distinto al esperado", {
        expected: expected.entity.signer,
        actual: metaAddress(signerAccount),
      });
    }

    if (expected.entity.consortiumPda && accounts.consortium !== expected.entity.consortiumPda) {
      mismatch("Consortium PDA distinta a la esperada", {
        expected: expected.entity.consortiumPda,
        actual: accounts.consortium,
      });
    }
    if (accounts.consortium) {
      const consortiumAddress = address(String(accounts.consortium));
      const [[expectedFundVault], [expectedReserveVault], [eventAuthority]] = await Promise.all([
        findFundVaultPda(consortiumAddress, { programAddress: this.programId }),
        findReserveVaultPda(consortiumAddress, { programAddress: this.programId }),
        findEventAuthorityPda({ programAddress: this.programId }),
      ]);
      if (accounts.fundVault && accounts.fundVault !== expectedFundVault) {
        mismatch("Fund vault no coincide con la PDA canónica");
      }
      if (accounts.reserveVault && accounts.reserveVault !== expectedReserveVault) {
        mismatch("Reserve vault no coincide con la PDA canónica");
      }
      if (accounts.eventAuthority && accounts.eventAuthority !== eventAuthority) {
        mismatch("eventAuthority no coincide con la PDA canónica");
      }
    }

    if (expected.entity.attestationPda) {
      if (accounts.attestation !== expected.entity.attestationPda) {
        mismatch("Attestation PDA distinta a la esperada", {
          expected: expected.entity.attestationPda,
          actual: accounts.attestation,
        });
      }
      if (accounts.authority) {
        const [canonical] = await findAttestationPda(address(String(accounts.authority)), {
          programAddress: this.programId,
        });
        if (canonical !== expected.entity.attestationPda) {
          mismatch("Attestation PDA no deriva canónicamente de authority", {
            authority: accounts.authority,
            expected: canonical,
          });
        }
      }
    }

    if (expected.kind === "CREATE_CONSORTIUM") {
      const [configPda] = await findConfigPda({ programAddress: this.programId });
      if (accounts.config !== configPda) mismatch("Config PDA inválida en createConsortium");
    }
    void eventRecord;
  }
}
