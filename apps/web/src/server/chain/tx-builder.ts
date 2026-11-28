import "server-only";

import {
  findAssociatedTokenPda,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import {
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findEventAuthorityPda,
  findFundVaultPda,
  findPaymentReceiptPda,
  findReserveVaultPda,
  getAttestCompanyInstructionAsync,
  getCreateConsortiumInstructionAsync,
  getDistributePaymentInstructionAsync,
  getPayExpenseInstructionAsync,
  getRefreshAttestationInstructionAsync,
  getRefundIfExpiredInstructionAsync,
  getReleaseFundInstructionAsync,
  getRevokeAttestationInstructionAsync,
  getSetOutcomeInstruction,
  getSignAndFundInstructionAsync,
  getWithdrawBeforeSealInstructionAsync,
  withOrderedRemainingAccounts,
} from "@hacka/solana-client";
import {
  address,
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Instruction,
} from "@solana/kit";

import { AppError } from "@/server/errors";
import type {
  Address as ChainAddress,
  AttestParams,
  TxBuilder,
  UnsignedTx,
} from "./ports";
import type { SolanaChainReader } from "./chain-reader";
import type { SolanaRpcClient } from "./rpc";

type ConsortiumOnChain = {
  mint: string;
  members: Array<{ authority: string }>;
};

type ConfigOnChain = {
  attester: string;
  usdcMint: string;
  treasury: string;
};

type CreateConsortiumParams = Parameters<TxBuilder["createConsortium"]>[0] & {
  /** Campos P1 que aún no expone el puerto TxBuilder (ver reporte). */
  reserveBps?: number;
  expensePayees?: ChainAddress[];
};

function asConfig(value: Record<string, unknown>): ConfigOnChain {
  if (
    typeof value.attester !== "string" ||
    typeof value.usdcMint !== "string" ||
    typeof value.treasury !== "string"
  ) {
    throw new AppError("CHAIN_MISMATCH", "Config on-chain incompleta");
  }
  return value as unknown as ConfigOnChain;
}

function asConsortium(value: Record<string, unknown> | null, pda: string): ConsortiumOnChain {
  if (!value) {
    throw new AppError("CHAIN_MISMATCH", "Consortium no existe on-chain", 422, {
      consortiumPda: pda,
    });
  }
  if (typeof value.mint !== "string" || !Array.isArray(value.members)) {
    throw new AppError("CHAIN_MISMATCH", "Consortium on-chain incompleto", 422, {
      consortiumPda: pda,
    });
  }
  return value as unknown as ConsortiumOnChain;
}

/** TxBuilder real: arma transacciones versionadas sin firmar para que las firme la wallet. */
export class SolanaTxBuilder implements TxBuilder {
  constructor(
    private readonly rpc: SolanaRpcClient,
    private readonly reader: SolanaChainReader,
    private readonly programId: Address,
  ) {}

  async createConsortium(p: CreateConsortiumParams): Promise<UnsignedTx> {
    const creator = address(p.creator);
    const [consortium] = await findConsortiumPda(creator, p.id, {
      programAddress: this.programId,
    });
    const config = await this.config();
    const [configPda, fundVault, reserveVault, eventAuthority] = await Promise.all([
      findConfigPda({ programAddress: this.programId }),
      findFundVaultPda(consortium, { programAddress: this.programId }),
      findReserveVaultPda(consortium, { programAddress: this.programId }),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    const ix = await getCreateConsortiumInstructionAsync(
      {
        creator: createNoopSigner(creator),
        config: configPda,
        consortium,
        usdcMint: address(config.usdcMint),
        fundVault,
        reserveVault,
        eventAuthority,
        program: this.programId,
        id: p.id,
        members: p.members.map((member) => ({
          authority: address(member.wallet),
          shareBps: member.shareBps,
          fundAmount: member.fundAmount,
        })),
        representativeIndex: p.representativeIndex,
        contractHash: p.contractHash,
        tenderRefHash: p.tenderRefHash,
        deadlineTs: p.deadlineTs,
        reserveBps: p.reserveBps ?? 0,
        expensePayees: (p.expensePayees ?? []).map((payee) => address(payee)),
      },
      { programAddress: this.programId },
    );
    const attestations = await Promise.all(
      p.members.map(async (member) => {
        const [pda] = await findAttestationPda(address(member.wallet), {
          programAddress: this.programId,
        });
        return pda;
      }),
    );
    const ordered = withOrderedRemainingAccounts(ix, attestations, { writable: false });
    return this.buildUnsigned(p.creator, [ordered as Instruction]);
  }

  async signAndFund(p: { consortium: ChainAddress; member: ChainAddress }): Promise<UnsignedTx> {
    const consortiumAddress = address(p.consortium);
    const member = address(p.member);
    const [configData, consortiumData] = await Promise.all([
      this.config(),
      this.reader.getConsortium(p.consortium),
    ]);
    const chain = asConsortium(consortiumData, p.consortium);
    const [attestation, memberAta, eventAuthority] = await Promise.all([
      findAttestationPda(member, { programAddress: this.programId }),
      this.ata(member, chain.mint),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    void configData;
    const ix = await getSignAndFundInstructionAsync(
      {
        member: createNoopSigner(member),
        consortium: consortiumAddress,
        attestation,
        usdcMint: address(chain.mint),
        memberAta,
        eventAuthority,
        program: this.programId,
      },
      { programAddress: this.programId },
    );
    return this.buildUnsigned(p.member, [ix as Instruction]);
  }

  async withdraw(p: { consortium: ChainAddress; member: ChainAddress }): Promise<UnsignedTx> {
    const member = address(p.member);
    const consortiumData = asConsortium(await this.reader.getConsortium(p.consortium), p.consortium);
    const [memberAta, eventAuthority] = await Promise.all([
      this.ata(member, consortiumData.mint),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    const ix = await getWithdrawBeforeSealInstructionAsync(
      {
        member: createNoopSigner(member),
        consortium: address(p.consortium),
        usdcMint: address(consortiumData.mint),
        memberAta,
        eventAuthority,
        program: this.programId,
      },
      { programAddress: this.programId },
    );
    return this.buildUnsigned(p.member, [ix as Instruction]);
  }

  async refundIfExpired(p: { consortium: ChainAddress; member: ChainAddress }): Promise<UnsignedTx> {
    const executor = address(p.member);
    const chain = asConsortium(await this.reader.getConsortium(p.consortium), p.consortium);
    const [eventAuthority, memberAtas] = await Promise.all([
      findEventAuthorityPda({ programAddress: this.programId }),
      this.memberAtas(chain),
    ]);
    const ix = await getRefundIfExpiredInstructionAsync(
      {
        executor: createNoopSigner(executor),
        consortium: address(p.consortium),
        usdcMint: address(chain.mint),
        eventAuthority,
        program: this.programId,
      },
      { programAddress: this.programId },
    );
    const ordered = withOrderedRemainingAccounts(ix, memberAtas, { writable: true });
    return this.buildUnsigned(p.member, [ordered as Instruction]);
  }

  async setOutcome(p: {
    consortium: ChainAddress;
    authority: ChainAddress;
    awarded: boolean;
  }): Promise<UnsignedTx> {
    const representative = address(p.authority);
    const eventAuthority = await findEventAuthorityPda({ programAddress: this.programId });
    const ix = getSetOutcomeInstruction(
      {
        representative: createNoopSigner(representative),
        consortium: address(p.consortium),
        eventAuthority,
        program: this.programId,
        awarded: p.awarded,
      },
      { programAddress: this.programId },
    );
    return this.buildUnsigned(p.authority, [ix as Instruction]);
  }

  async releaseFund(p: { consortium: ChainAddress; authority: ChainAddress }): Promise<UnsignedTx> {
    const executor = address(p.authority);
    const chain = asConsortium(await this.reader.getConsortium(p.consortium), p.consortium);
    const [eventAuthority, memberAtas] = await Promise.all([
      findEventAuthorityPda({ programAddress: this.programId }),
      this.memberAtas(chain),
    ]);
    const ix = await getReleaseFundInstructionAsync(
      {
        executor: createNoopSigner(executor),
        consortium: address(p.consortium),
        usdcMint: address(chain.mint),
        eventAuthority,
        program: this.programId,
      },
      { programAddress: this.programId },
    );
    const ordered = withOrderedRemainingAccounts(ix, memberAtas, { writable: true });
    return this.buildUnsigned(p.authority, [ordered as Instruction]);
  }

  async distributePayment(p: {
    consortium: ChainAddress;
    payer: ChainAddress;
    amount: bigint;
    referenceHash: Uint8Array;
  }): Promise<UnsignedTx> {
    const payer = address(p.payer);
    const consortiumAddress = address(p.consortium);
    const [config, chainRecord] = await Promise.all([
      this.config(),
      this.reader.getConsortium(p.consortium),
    ]);
    const chain = asConsortium(chainRecord, p.consortium);
    const [paymentReceipt, payerAta, reserveVault, eventAuthority, memberAtas] = await Promise.all([
      findPaymentReceiptPda(consortiumAddress, p.referenceHash, {
        programAddress: this.programId,
      }),
      this.ata(payer, chain.mint),
      findReserveVaultPda(consortiumAddress, { programAddress: this.programId }),
      findEventAuthorityPda({ programAddress: this.programId }),
      this.memberAtas(chain),
    ]);
    const ix = await getDistributePaymentInstructionAsync(
      {
        payer: createNoopSigner(payer),
        consortium: consortiumAddress,
        paymentReceipt,
        usdcMint: address(chain.mint),
        payerAta,
        treasury: address(config.treasury),
        reserveVault,
        eventAuthority,
        program: this.programId,
        amount: p.amount,
        referenceHash: p.referenceHash,
      },
      { programAddress: this.programId },
    );
    const ordered = withOrderedRemainingAccounts(ix, memberAtas, { writable: true });
    return this.buildUnsigned(p.payer, [ordered as Instruction]);
  }

  async payExpense(p: {
    consortium: ChainAddress;
    representative: ChainAddress;
    payee: ChainAddress;
    amount: bigint;
    expenseRefHash: Uint8Array;
  }): Promise<UnsignedTx> {
    const representative = address(p.representative);
    const payee = address(p.payee);
    const chain = asConsortium(await this.reader.getConsortium(p.consortium), p.consortium);
    const [payeeAta, eventAuthority] = await Promise.all([
      this.ata(payee, chain.mint),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    const ix = await getPayExpenseInstructionAsync(
      {
        representative: createNoopSigner(representative),
        consortium: address(p.consortium),
        payee,
        usdcMint: address(chain.mint),
        payeeAta,
        eventAuthority,
        program: this.programId,
        amount: p.amount,
        expenseRefHash: p.expenseRefHash,
      },
      { programAddress: this.programId },
    );
    return this.buildUnsigned(p.representative, [ix as Instruction]);
  }

  async attest(p: AttestParams): Promise<unknown[]> {
    const config = await this.config();
    const [attestation, eventAuthority] = await Promise.all([
      this.attestationPdaWithProgram(p.authority),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    const ix = await getAttestCompanyInstructionAsync(
      {
        attester: createNoopSigner(address(config.attester)),
        authority: address(p.authority),
        attestation,
        eventAuthority,
        program: this.programId,
        rootHash: p.rootHash,
        cuitCommitment: p.cuitCommitment,
        isLocal: p.isLocal,
        expiresAt: p.expiresAt,
      },
      { programAddress: this.programId },
    );
    return [ix];
  }

  async refreshAttestation(p: AttestParams): Promise<unknown[]> {
    const config = await this.config();
    const [attestation, eventAuthority] = await Promise.all([
      this.attestationPdaWithProgram(p.authority),
      findEventAuthorityPda({ programAddress: this.programId }),
    ]);
    const ix = await getRefreshAttestationInstructionAsync(
      {
        attester: createNoopSigner(address(config.attester)),
        authority: address(p.authority),
        attestation,
        eventAuthority,
        program: this.programId,
        rootHash: p.rootHash,
        isLocal: p.isLocal,
        expiresAt: p.expiresAt,
      },
      { programAddress: this.programId },
    );
    return [ix];
  }

  async revokeAttestation(p: {
    authority: ChainAddress;
    attestation: ChainAddress;
  }): Promise<unknown[]> {
    const config = await this.config();
    const eventAuthority = await findEventAuthorityPda({ programAddress: this.programId });
    const ix = await getRevokeAttestationInstructionAsync(
      {
        attester: createNoopSigner(address(config.attester)),
        authority: address(p.authority),
        attestation: address(p.attestation),
        eventAuthority,
        program: this.programId,
      },
      { programAddress: this.programId },
    );
    return [ix];
  }

  async attestationPda(authority: ChainAddress): Promise<ChainAddress> {
    return this.attestationPdaWithProgram(authority);
  }

  private async attestationPdaWithProgram(authority: ChainAddress): Promise<Address> {
    const [pda] = await findAttestationPda(address(authority), {
      programAddress: this.programId,
    });
    return pda;
  }

  private async config(): Promise<ConfigOnChain> {
    return asConfig(await this.reader.getConfig());
  }

  private async ata(owner: Address, mint: string): Promise<Address> {
    const [ata] = await findAssociatedTokenPda({
      owner,
      mint: address(mint),
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });
    return ata;
  }

  /** ATAs en el orden exacto de `members[]` on-chain (== consortium_members.position). */
  private async memberAtas(chain: ConsortiumOnChain): Promise<Address[]> {
    return Promise.all(chain.members.map((member) => this.ata(address(member.authority), chain.mint)));
  }

  private async buildUnsigned(feePayer: ChainAddress, instructions: Instruction[]): Promise<UnsignedTx> {
    const { value: latestBlockhash } = await this.rpc.read((rpc) =>
      rpc.getLatestBlockhash({ commitment: "confirmed" }).send(),
    );
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(address(feePayer), m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions(instructions, m),
    );
    const transaction = compileTransaction(message);
    const lastValidBlockHeight = Number(latestBlockhash.lastValidBlockHeight);
    if (!Number.isSafeInteger(lastValidBlockHeight) || lastValidBlockHeight <= 0) {
      throw new AppError("INTERNAL", "lastValidBlockHeight fuera de rango");
    }
    return {
      base64: getBase64EncodedWireTransaction(transaction),
      version: 0,
      blockhash: latestBlockhash.blockhash,
      lastValidBlockHeight,
    };
  }
}
