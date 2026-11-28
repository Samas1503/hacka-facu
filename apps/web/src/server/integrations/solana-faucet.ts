import "server-only";

import {
  address,
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type KeyPairSigner,
} from "@solana/kit";
import {
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getMintToCheckedInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";

import type { TokenFaucet, UsdcMintResult } from "@/server/ports/token-faucet";

export const USDC_DECIMALS = 6;

export interface SolanaFaucetConfig {
  rpcUrl: string;
  /** NEXT_PUBLIC_USDC_MINT (SPL Token clásico, 6 decimales). */
  usdcMint?: string;
  /** USDC_MINT_AUTHORITY_SECRET: keypair base58 o JSON `[..64 bytes]`. Paga la ATA y el fee. */
  mintAuthoritySecret?: string;
}

/** Decodifica el secreto sin incluirlo nunca en mensajes de error. */
function parseSecretKey(secret: string): Uint8Array {
  const s = secret.trim();
  try {
    const bytes = s.startsWith("[")
      ? Uint8Array.from(JSON.parse(s) as number[])
      : Uint8Array.from(getBase58Encoder().encode(s));
    if (bytes.length !== 64) throw new Error();
    return bytes;
  } catch {
    throw new Error("USDC_MINT_AUTHORITY_SECRET inválida (se espera keypair de 64 bytes)");
  }
}

/** Faucet real contra Devnet con @solana/kit (sin websockets: solo envía). */
export class SolanaTokenFaucet implements TokenFaucet {
  private readonly rpc;
  private authority?: Promise<KeyPairSigner>;

  constructor(private readonly config: SolanaFaucetConfig) {
    this.rpc = createSolanaRpc(config.rpcUrl);
  }

  async airdropSol(wallet: string, amount: bigint): Promise<string> {
    return this.rpc
      .requestAirdrop(address(wallet), lamports(amount), { commitment: "confirmed" })
      .send();
  }

  async mintUsdc(wallet: string, amount: bigint): Promise<UsdcMintResult> {
    const { usdcMint, mintAuthoritySecret } = this.config;
    if (!usdcMint || !mintAuthoritySecret) return { status: "not_configured" };

    if (!this.authority) {
      this.authority = createKeyPairSignerFromBytes(parseSecretKey(mintAuthoritySecret));
    }
    const authority = await this.authority;
    const mint = address(usdcMint);
    const owner = address(wallet);

    const [ata] = await findAssociatedTokenPda({
      owner,
      mint,
      tokenProgram: TOKEN_PROGRAM_ADDRESS,
    });
    const createAta = await getCreateAssociatedTokenIdempotentInstructionAsync({
      payer: authority,
      ata,
      owner,
      mint,
    });
    const mintTo = getMintToCheckedInstruction({
      mint,
      token: ata,
      mintAuthority: authority,
      amount,
      decimals: USDC_DECIMALS,
    });

    const { value: latestBlockhash } = await this.rpc
      .getLatestBlockhash({ commitment: "confirmed" })
      .send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(authority, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
      (m) => appendTransactionMessageInstructions([createAta, mintTo], m),
    );
    const signed = await signTransactionMessageWithSigners(message);
    await this.rpc
      .sendTransaction(getBase64EncodedWireTransaction(signed), {
        encoding: "base64",
        preflightCommitment: "confirmed",
      })
      .send();
    return { status: "ok", signature: getSignatureFromTransaction(signed) };
  }
}
