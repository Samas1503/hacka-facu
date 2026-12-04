/**
 * Puertos de cadena — docs/architecture/blockchain/checkeo-datos.md §2–§4.
 * La implementación real la hace el equipo de blockchain; el backend solo
 * depende de estas interfaces (FakeChain en desarrollo/tests).
 */

/** Pubkey Solana (base58). */
export type Address = string;

export type MemberInput = {
  wallet: Address;
  shareBps: number;
  fundAmount: bigint;
};

export type UnsignedTx = {
  base64: string;
  version: 0 | 1;
  blockhash: string;
  lastValidBlockHeight: number;
};

export type TxKind =
  | "ATTEST"
  | "REFRESH_ATTEST"
  | "REVOKE_ATTEST"
  | "CREATE_CONSORTIUM"
  | "SIGN_AND_FUND"
  | "WITHDRAW"
  | "REFUND_EXPIRED"
  | "SET_OUTCOME"
  | "RELEASE_FUND"
  | "DISTRIBUTE_PAYMENT"
  | "PAY_EXPENSE";

export type VerifiedEvent = {
  kind: TxKind;
  signature: string;
  slot: bigint;
  blockTime: number;
  accounts: Record<string, Address>;
  data: Record<string, unknown>;
};

export type VerifyExpected = {
  kind: TxKind;
  entity: {
    consortiumPda?: Address;
    attestationPda?: Address;
    signer?: Address;
  };
};

export interface TxBuilder {
  createConsortium(p: {
    creator: Address;
    id: bigint;
    members: MemberInput[];
    representativeIndex: number;
    contractHash: Uint8Array;
    tenderRefHash: Uint8Array;
    deadlineTs: bigint;
  }): Promise<UnsignedTx>;

  signAndFund(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx>;

  withdraw(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx>;

  refundIfExpired(p: {
    consortium: Address;
    member: Address;
  }): Promise<UnsignedTx>;

  setOutcome(p: {
    consortium: Address;
    authority: Address;
    awarded: boolean;
  }): Promise<UnsignedTx>;

  releaseFund(p: {
    consortium: Address;
    authority: Address;
  }): Promise<UnsignedTx>;

  distributePayment(p: {
    consortium: Address;
    payer: Address;
    amount: bigint;
    referenceHash: Uint8Array;
  }): Promise<UnsignedTx>;

  /** P1, cascada */
  payExpense(p: {
    consortium: Address;
    representative: Address;
    payee: Address;
    amount: bigint;
    expenseRefHash: Uint8Array;
  }): Promise<UnsignedTx>;

  attest(p: AttestParams): Promise<unknown[]>;

  /** PDA `["attestation", company_authority]` (contratos.md §2). */
  attestationPda(authority: Address): Promise<Address>;

  /** `refresh_attestation`: re-emite sobre la PDA existente. Lo firma AttesterSigner. */
  refreshAttestation(p: AttestParams): Promise<unknown[]>;

  /** `revoke_attestation`. Lo firma AttesterSigner. */
  revokeAttestation(p: {
    authority: Address;
    attestation: Address;
  }): Promise<unknown[]>;
}

export type AttestParams = {
  authority: Address;
  rootHash: Uint8Array;
  cuitCommitment: Uint8Array;
  isLocal: boolean;
  /** Unix seconds. */
  expiresAt: bigint;
};

export interface ChainVerifier {
  verify(signature: string, expected: VerifyExpected): Promise<VerifiedEvent>;
}

export interface ChainReader {
  getConfig(): Promise<Record<string, unknown>>;
  getAttestation(authority: Address): Promise<Record<string, unknown> | null>;
  getConsortium(pda: Address): Promise<Record<string, unknown> | null>;
  getVaultBalance(consortiumPda: Address): Promise<bigint>;
  listPaymentReceipts(consortiumPda: Address): Promise<Record<string, unknown>[]>;
  getTokenBalance(ata: Address): Promise<bigint>;
}
