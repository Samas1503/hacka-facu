import {
  createSolanaRpc,
  devnet,
  getBase64Encoder,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  getTransactionDecoder,
  partiallySignTransaction,
  type Signature,
} from "@solana/kit";
import { apiFetch } from "@/lib/api-client";
import { getDemoWalletSigner } from "@/lib/demo-wallets";
import { ConfirmTxRequest, ConfirmTxResponse } from "@consorcios/shared/api/tx";
import type { PrepareTxResponse } from "@consorcios/shared/api/consortia";
import type { TxKind } from "@consorcios/shared/domain";

function rpcUrl(): string {
  return process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
}

function rpc() {
  return createSolanaRpc(devnet(rpcUrl()));
}

export type PreparedTxLike = Pick<PrepareTxResponse, "unsignedTx" | "kind" | "entityId">;

export type ClientTxResult = {
  signature: string;
  confirmation: ConfirmTxResponse;
};

/**
 * Firma la tx v0 preparada por la API con la burner del rol activo, la envía al RPC
 * público de Devnet, espera confirmación y avisa al backend (`prepare → sign → submit → confirm`).
 */
export async function signSendAndConfirm(
  prepared: PreparedTxLike,
  roleId: string,
  opts: { waitForChain?: boolean } = {},
): Promise<ClientTxResult> {
  const signer = await getDemoWalletSigner(roleId);
  const wireBytes = getBase64Encoder().encode(prepared.unsignedTx.base64);
  const unsigned = getTransactionDecoder().decode(wireBytes);

  if (!(signer.address in unsigned.signatures)) {
    throw new Error(`La wallet ${signer.address} no es firmante de esta transacción`);
  }

  const signed = await partiallySignTransaction([signer.keyPair], unsigned);
  const signedWire = getBase64EncodedWireTransaction(signed);
  const signature = getSignatureFromTransaction(signed);

  const client = rpc();
  await client
    .sendTransaction(signedWire, {
      encoding: "base64",
      preflightCommitment: "confirmed",
      skipPreflight: false,
    })
    .send();

  if (opts.waitForChain !== false) {
    await waitForSignature(signature);
  }

  const body: ConfirmTxRequest = {
    signature,
    kind: prepared.kind as TxKind,
    entityId: prepared.entityId,
  };
  const confirmation = await apiFetch("/api/tx/confirm", ConfirmTxResponse, {
    method: "POST",
    body,
  });
  return { signature, confirmation };
}

/** Espera a que la tx quede confirmed/finalized antes de llamar al verifier del backend. */
export async function waitForSignature(signature: string, timeoutMs = 60_000): Promise<void> {
  const client = rpc();
  const started = Date.now();
  let lastErr: unknown = null;
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await client
        .getSignatureStatuses([signature as Signature], { searchTransactionHistory: true })
        .send();
      const status = res.value[0];
      if (status?.err) {
        throw new Error(`La transacción falló on-chain: ${JSON.stringify(status.err)}`);
      }
      if (
        status?.confirmationStatus === "confirmed" ||
        status?.confirmationStatus === "finalized"
      ) {
        return;
      }
    } catch (err) {
      lastErr = err;
    }
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  if (lastErr) throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  throw new Error("La transacción fue enviada pero tardó demasiado en confirmarse");
}
