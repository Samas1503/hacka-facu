import "server-only";

import {
  COMPANY_ATTESTATION_DISCRIMINATOR,
  CONFIG_DISCRIMINATOR,
  CONSORTIUM_DISCRIMINATOR,
  PAYMENT_RECEIPT_DISCRIMINATOR,
  findAttestationPda,
  findConfigPda,
  findFundVaultPda,
  findReserveVaultPda,
  getCompanyAttestationDecoder,
  getCompanyAttestationSize,
  getConfigDecoder,
  getConfigSize,
  getConsortiumDecoder,
  getPaymentReceiptDecoder,
  getPaymentReceiptSize,
} from "@hacka/solana-client";
import {
  address,
  getAddressEncoder,
  getBase64Decoder,
  type Address,
  type ReadonlyUint8Array,
} from "@solana/kit";

import { AppError } from "@/server/errors";
import type { Address as ChainAddress, ChainReader } from "./ports";
import type { SolanaRpcClient } from "./rpc";

const COMMITMENT = { commitment: "confirmed" } as const;

export function bytesEqualPrefix(data: ReadonlyUint8Array, prefix: ReadonlyUint8Array): boolean {
  return data.length >= prefix.length && prefix.every((byte, index) => data[index] === byte);
}

function rpcDataBytes(data: unknown): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (Array.isArray(data) && typeof data[0] === "string") {
    // El RPC devuelve [base64, "base64"]. Buffer es server-side y evita depender
    // de la representación interna del cliente RPC.
    return Uint8Array.from(Buffer.from(data[0], "base64"));
  }
  throw new AppError("CHAIN_MISMATCH", "Cuenta RPC con data en formato desconocido");
}

function accountRecord<T extends object>(pubkey: string, owner: unknown, decoded: T): Record<string, unknown> {
  return { ...decoded, address: pubkey, owner };
}

/**
 * Lee cuentas del programa tratando los datos on-chain como no confiables:
 * owner, discriminator y tamaño se verifican antes de decodificar (checkeo §4).
 */
export class SolanaChainReader implements ChainReader {
  constructor(
    private readonly rpc: SolanaRpcClient,
    private readonly programId: Address,
  ) {}

  async getConfig(): Promise<Record<string, unknown>> {
    const [pda] = await findConfigPda({ programAddress: this.programId });
    const account = await this.fetchProgramAccount(pda, CONFIG_DISCRIMINATOR, getConfigSize());
    if (!account) throw new AppError("CHAIN_MISMATCH", "Config on-chain no encontrada");
    return accountRecord(pda, account.owner, getConfigDecoder().decode(account.data));
  }

  async getAttestation(authority: ChainAddress): Promise<Record<string, unknown> | null> {
    const [pda] = await findAttestationPda(address(authority), { programAddress: this.programId });
    const account = await this.fetchProgramAccount(
      pda,
      COMPANY_ATTESTATION_DISCRIMINATOR,
      getCompanyAttestationSize(),
      { missingOk: true },
    );
    if (!account) return null;
    return accountRecord(pda, account.owner, {
      ...getCompanyAttestationDecoder().decode(account.data),
      attestationPda: pda,
    });
  }

  async getConsortium(pda: ChainAddress): Promise<Record<string, unknown> | null> {
    const account = await this.fetchProgramAccount(
      address(pda),
      CONSORTIUM_DISCRIMINATOR,
      8,
      { missingOk: true },
    );
    if (!account) return null;
    try {
      return accountRecord(pda, account.owner, {
        ...getConsortiumDecoder().decode(account.data),
        consortiumPda: pda,
      });
    } catch (cause) {
      throw new AppError("CHAIN_MISMATCH", "Cuenta Consortium inválida o truncada", 422, {
        consortiumPda: pda,
        cause: cause instanceof Error ? cause.message : String(cause),
      });
    }
  }

  async getVaultBalance(consortiumPda: ChainAddress): Promise<bigint> {
    const [vault] = await findFundVaultPda(address(consortiumPda), {
      programAddress: this.programId,
    });
    return this.getTokenBalance(vault);
  }

  /** Extra (fuera del puerto mínimo): balance del reserve vault PDA. */
  async getReserveVaultBalance(consortiumPda: ChainAddress): Promise<bigint> {
    const [vault] = await findReserveVaultPda(address(consortiumPda), {
      programAddress: this.programId,
    });
    return this.getTokenBalance(vault);
  }

  async listPaymentReceipts(consortiumPda: ChainAddress): Promise<Record<string, unknown>[]> {
    // PaymentReceipt layout: discriminator (8) + consortium pubkey (32).
    const encodedConsortium = getAddressEncoder().encode(address(consortiumPda));
    const rowsResponse = await this.rpc.read((rpc) =>
      rpc
        .getProgramAccounts(this.programId, {
          ...COMMITMENT,
          encoding: "base64",
          withContext: true,
          filters: [
            {
              memcmp: {
                offset: BigInt(0),
                // El RPC exige el tipo brandeado Base64EncodedBytes; el decoder
                // garantiza el encoding y el cast no altera el valor.
                bytes: getBase64Decoder().decode(PAYMENT_RECEIPT_DISCRIMINATOR) as never,
                encoding: "base64",
              },
            },
            {
              memcmp: {
                offset: BigInt(8),
                bytes: getBase64Decoder().decode(encodedConsortium) as never,
                encoding: "base64",
              },
            },
          ],
        })
        .send(),
    );

    const receipts: Record<string, unknown>[] = [];
    for (const row of rowsResponse.value) {
      const data = rpcDataBytes(row.account.data);
      if (row.account.owner !== this.programId) {
        throw new AppError("CHAIN_MISMATCH", "PaymentReceipt con owner inválido", 422, {
          receipt: row.pubkey,
        });
      }
      if (data.length !== getPaymentReceiptSize()) {
        throw new AppError("CHAIN_MISMATCH", "PaymentReceipt con tamaño inválido", 422, {
          receipt: row.pubkey,
          expectedSize: getPaymentReceiptSize(),
          actualSize: data.length,
        });
      }
      if (!bytesEqualPrefix(data, PAYMENT_RECEIPT_DISCRIMINATOR)) {
        throw new AppError("CHAIN_MISMATCH", "PaymentReceipt con discriminator inválido", 422, {
          receipt: row.pubkey,
        });
      }
      receipts.push(
        accountRecord(row.pubkey, row.account.owner, {
          ...getPaymentReceiptDecoder().decode(data),
          paymentReceiptPda: row.pubkey,
        }),
      );
    }
    return receipts;
  }

  async getTokenBalance(ata: ChainAddress): Promise<bigint> {
    try {
      const response = await this.rpc.read((rpc) =>
        rpc.getTokenAccountBalance(address(ata), COMMITMENT).send(),
      );
      return BigInt(response.value.amount);
    } catch (error) {
      // Una ATA inexistente se interpreta como 0 para reconciliación; otros
      // errores RPC se propagan porque no permiten afirmar el saldo.
      if (error instanceof Error && /could not find account|account not found/i.test(error.message)) {
        return BigInt(0);
      }
      throw error;
    }
  }

  /** Lectura cruda validada; la reutilizan verifier/tx-builder. */
  async fetchProgramAccount(
    accountAddress: Address,
    discriminator: ReadonlyUint8Array,
    expectedSize: number,
    options: { missingOk?: boolean } = {},
  ): Promise<{ owner: string; data: Uint8Array } | null> {
    const response = await this.rpc.read((rpc) =>
      rpc
        .getAccountInfo(accountAddress, { ...COMMITMENT, encoding: "base64" })
        .send(),
    );
    const account = response.value;
    if (!account) {
      if (options.missingOk) return null;
      throw new AppError("CHAIN_MISMATCH", "Cuenta on-chain no encontrada", 422, {
        account: accountAddress,
      });
    }
    if (account.owner !== this.programId) {
      throw new AppError("CHAIN_MISMATCH", "Cuenta con owner distinto al programa", 422, {
        account: accountAddress,
        expectedOwner: this.programId,
        actualOwner: account.owner,
      });
    }
    const data = rpcDataBytes(account.data);
    if (data.length < expectedSize) {
      throw new AppError("CHAIN_MISMATCH", "Cuenta con tamaño inválido", 422, {
        account: accountAddress,
        expectedSize,
        actualSize: data.length,
      });
    }
    if (!bytesEqualPrefix(data, discriminator)) {
      throw new AppError("CHAIN_MISMATCH", "Cuenta con discriminator inválido", 422, {
        account: accountAddress,
      });
    }
    return { owner: account.owner, data };
  }
}
