import { AppError } from "@/server/errors";
import type {
  Address,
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

  async attest(p: {
    authority: Address;
    rootHash: Uint8Array;
    cuitCommitment: Uint8Array;
    isLocal: boolean;
    expiresAt: bigint;
  }): Promise<unknown[]> {
    void p;
    return [];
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
