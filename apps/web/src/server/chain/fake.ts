import { createHash } from "node:crypto";
import { AppError } from "@/server/errors";
import type {
  Address,
  AttestParams,
  ChainReader,
  ChainVerifier,
  MemberInput,
  TxBuilder,
  TxKind,
  UnsignedTx,
  VerifiedEvent,
  VerifyExpected,
} from "./ports";

function fakeUnsignedTx(label: string): UnsignedTx {
  const payload = Buffer.from(`fake:${label}`, "utf8").toString("base64");
  return {
    base64: payload,
    version: 0,
    blockhash: "11111111111111111111111111111111",
    lastValidBlockHeight: 1,
  };
}

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Base58 (alfabeto Bitcoin/Solana). Solo para direcciones/firmas simuladas. */
export function fakeBase58(bytes: Uint8Array): string {
  let n = BigInt(0);
  for (const b of bytes) n = n * BigInt(256) + BigInt(b);
  let out = "";
  while (n > BigInt(0)) {
    out = B58[Number(n % BigInt(58))] + out;
    n /= BigInt(58);
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = "1" + out;
  }
  return out;
}

/** Instrucción simulada que devuelve el TxBuilder fake (attest/refresh/revoke). */
export type FakeInstruction = {
  fake: true;
  kind: TxKind;
  accounts: Record<string, Address>;
  data: Record<string, unknown>;
};

export function isFakeInstruction(ix: unknown): ix is FakeInstruction {
  return (
    typeof ix === "object" &&
    ix !== null &&
    (ix as { fake?: unknown }).fake === true &&
    typeof (ix as { kind?: unknown }).kind === "string"
  );
}

function hex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

/**
 * Implementación in-memory de los tres puertos de cadena para desarrollo y tests.
 * No habla con RPC; la implementación real la hace blockchain después.
 */
export class FakeChain implements TxBuilder, ChainVerifier, ChainReader {
  private readonly verified = new Map<string, VerifiedEvent>();
  private readonly consortia = new Map<string, Record<string, unknown>>();
  private readonly attestations = new Map<string, Record<string, unknown>>();
  private readonly vaultBalances = new Map<string, bigint>();
  private readonly tokenBalances = new Map<string, bigint>();
  private readonly paymentReceipts = new Map<string, Record<string, unknown>[]>();
  private config: Record<string, unknown> = {
    attester: "FakeAttester111111111111111111111111111",
    programId: "FakeProgram1111111111111111111111111111",
  };

  // --- TxBuilder ---

  async createConsortium(p: {
    creator: Address;
    id: bigint;
    members: MemberInput[];
    representativeIndex: number;
    contractHash: Uint8Array;
    tenderRefHash: Uint8Array;
    deadlineTs: bigint;
  }): Promise<UnsignedTx> {
    const pda = `consortium:${p.id.toString()}`;
    this.consortia.set(pda, {
      creator: p.creator,
      id: p.id.toString(),
      members: p.members,
      representativeIndex: p.representativeIndex,
      deadlineTs: p.deadlineTs.toString(),
      status: "OPEN",
    });
    return fakeUnsignedTx(`createConsortium:${pda}`);
  }

  async signAndFund(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(`signAndFund:${p.consortium}:${p.member}`);
  }

  async withdraw(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(`withdraw:${p.consortium}:${p.member}`);
  }

  async refundIfExpired(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(`refundIfExpired:${p.consortium}:${p.member}`);
  }

  async setOutcome(p: {
    consortium: Address;
    authority: Address;
    awarded: boolean;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(
      `setOutcome:${p.consortium}:${p.awarded ? "awarded" : "lost"}`,
    );
  }

  async releaseFund(p: {
    consortium: Address;
    authority: Address;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(`releaseFund:${p.consortium}`);
  }

  async distributePayment(p: {
    consortium: Address;
    payer: Address;
    amount: bigint;
    referenceHash: Uint8Array;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(
      `distributePayment:${p.consortium}:${p.amount.toString()}`,
    );
  }

  async payExpense(p: {
    consortium: Address;
    representative: Address;
    payee: Address;
    amount: bigint;
    expenseRefHash: Uint8Array;
  }): Promise<UnsignedTx> {
    return fakeUnsignedTx(
      `payExpense:${p.consortium}:${p.payee}:${p.amount.toString()}`,
    );
  }

  async attest(p: AttestParams): Promise<unknown[]> {
    return [await this.attestIx("ATTEST", p)];
  }

  async refreshAttestation(p: AttestParams): Promise<unknown[]> {
    return [await this.attestIx("REFRESH_ATTEST", p)];
  }

  async revokeAttestation(p: {
    authority: Address;
    attestation: Address;
  }): Promise<unknown[]> {
    const ix: FakeInstruction = {
      fake: true,
      kind: "REVOKE_ATTEST",
      accounts: { attestation: p.attestation, authority: p.authority },
      data: {},
    };
    return [ix];
  }

  /** PDA simulada determinística: base58(sha256("attestation" ‖ authority)). */
  async attestationPda(authority: Address): Promise<Address> {
    return fakeBase58(
      createHash("sha256").update("attestation").update(authority).digest(),
    );
  }

  private async attestIx(
    kind: TxKind,
    p: AttestParams,
  ): Promise<FakeInstruction> {
    return {
      fake: true,
      kind,
      accounts: {
        attestation: await this.attestationPda(p.authority),
        authority: p.authority,
      },
      data: {
        rootHash: hex(p.rootHash),
        cuitCommitment: hex(p.cuitCommitment),
        isLocal: p.isLocal,
        expiresAt: p.expiresAt.toString(),
      },
    };
  }

  // --- "Envío" simulado (lo usa FakeAttesterSigner) ---

  private verifyFailure: AppError | null = null;

  /**
   * Registra como confirmada una tx firmada por `signer` con instrucciones fake,
   * para que `verify(signature)` la encuentre. Actualiza las attestations leídas
   * por `getAttestation`.
   */
  submit(signature: string, signer: Address, instructions: unknown[]): void {
    const ix = instructions.find(isFakeInstruction);
    if (!ix) return;
    this.verified.set(
      signature,
      FakeChain.event(
        ix.kind,
        signature,
        { ...ix.accounts, signer },
        { ...ix.data },
      ),
    );
    const authority = ix.accounts.authority;
    if (!authority) return;
    if (ix.kind === "ATTEST" || ix.kind === "REFRESH_ATTEST") {
      this.attestations.set(authority, {
        ...ix.data,
        authority,
        issuer: signer,
        revoked: false,
      });
    } else if (ix.kind === "REVOKE_ATTEST") {
      const prev = this.attestations.get(authority);
      if (prev) this.attestations.set(authority, { ...prev, revoked: true });
    }
  }

  /** Tests: hace fallar todos los `verify` con `error` (`null` = normal). */
  failVerify(
    error: AppError | null = new AppError(
      "CHAIN_MISMATCH",
      "Verificación simulada fallida",
      422,
    ),
  ): void {
    this.verifyFailure = error;
  }

  // --- ChainVerifier ---

  /** Registra un evento verificado para que `verify` lo devuelva. */
  seedVerified(signature: string, event: VerifiedEvent): void {
    this.verified.set(signature, event);
  }

  async verify(
    signature: string,
    expected: VerifyExpected,
  ): Promise<VerifiedEvent> {
    if (this.verifyFailure) throw this.verifyFailure;
    const event = this.verified.get(signature);
    if (!event) {
      throw new AppError(
        "TX_NOT_CONFIRMED",
        `Transacción no confirmada: ${signature}`,
      );
    }
    if (event.kind !== expected.kind) {
      throw new AppError("CHAIN_MISMATCH", "TxKind no coincide", 422, {
        expected: expected.kind,
        actual: event.kind,
      });
    }
    for (const [key, want] of [
      ["attestation", expected.entity.attestationPda],
      ["consortium", expected.entity.consortiumPda],
      ["signer", expected.entity.signer],
    ] as const) {
      const got =
        event.accounts[key] ??
        (key === "consortium" ? event.accounts.consortiumPda : undefined);
      if (want && got !== undefined && got !== want) {
        throw new AppError("CHAIN_MISMATCH", `Cuenta ${key} no coincide`, 422, {
          expected: want,
          actual: got,
        });
      }
    }
    return event;
  }

  // --- ChainReader ---

  seedConsortium(pda: Address, data: Record<string, unknown>): void {
    this.consortia.set(pda, data);
  }

  seedAttestation(authority: Address, data: Record<string, unknown>): void {
    this.attestations.set(authority, data);
  }

  seedVaultBalance(consortiumPda: Address, balance: bigint): void {
    this.vaultBalances.set(consortiumPda, balance);
  }

  seedTokenBalance(ata: Address, balance: bigint): void {
    this.tokenBalances.set(ata, balance);
  }

  seedPaymentReceipts(
    consortiumPda: Address,
    receipts: Record<string, unknown>[],
  ): void {
    this.paymentReceipts.set(consortiumPda, receipts);
  }

  seedConfig(config: Record<string, unknown>): void {
    this.config = config;
  }

  async getConfig(): Promise<Record<string, unknown>> {
    return { ...this.config };
  }

  async getAttestation(
    authority: Address,
  ): Promise<Record<string, unknown> | null> {
    return this.attestations.get(authority) ?? null;
  }

  async getConsortium(pda: Address): Promise<Record<string, unknown> | null> {
    return this.consortia.get(pda) ?? null;
  }

  async getVaultBalance(consortiumPda: Address): Promise<bigint> {
    return this.vaultBalances.get(consortiumPda) ?? BigInt(0);
  }

  async listPaymentReceipts(
    consortiumPda: Address,
  ): Promise<Record<string, unknown>[]> {
    return this.paymentReceipts.get(consortiumPda) ?? [];
  }

  async getTokenBalance(ata: Address): Promise<bigint> {
    return this.tokenBalances.get(ata) ?? BigInt(0);
  }

  /** Helper de tests: arma un VerifiedEvent mínimo. */
  static event(
    kind: TxKind,
    signature: string,
    accounts: Record<string, Address> = {},
    data: Record<string, unknown> = {},
  ): VerifiedEvent {
    return {
      kind,
      signature,
      slot: BigInt(1),
      blockTime: Math.floor(Date.now() / 1000),
      accounts,
      data,
    };
  }
}
