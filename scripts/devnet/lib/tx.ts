import { createInterface } from "node:readline/promises";

import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
  type Signature,
  type TransactionMessage,
  type TransactionMessageWithFeePayer,
  type TransactionMessageWithSigners,
} from "@solana/kit";

import { confirmSignature, rpcCall, type RpcRuntime } from "./rpc";
import { formatSol, jsonSafe, solscanTxUrl } from "./utils";

export type TxExecutionResult = {
  label: string;
  signature: Signature | null;
  solscan: string | null;
  dryRun: boolean;
  unitsConsumed: bigint | null;
  logs: string[] | null;
};

export type TxExecutionOptions = {
  label: string;
  feePayer: KeyPairSigner;
  instructions: readonly Instruction[];
  /** Líneas legibles con montos/cuentas relevantes. Nunca incluir secretos. */
  details?: readonly string[];
};

type SignableTransactionMessage = TransactionMessage &
  TransactionMessageWithFeePayer &
  TransactionMessageWithSigners;

function redactRpcUrl(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "RPC inválido";
  }
}

type MaybeSignerAccountMeta = {
  address?: string;
  signer?: { address?: string };
};

function collectSignerAddresses(instructions: readonly Instruction[], feePayer: KeyPairSigner): string[] {
  const signers = new Set<string>([feePayer.address]);
  for (const instruction of instructions) {
    for (const account of instruction.accounts ?? []) {
      const maybe = account as MaybeSignerAccountMeta;
      if (maybe.signer?.address) signers.add(maybe.signer.address);
    }
  }
  return [...signers];
}

function printTxSummary(runtime: RpcRuntime, options: TxExecutionOptions): void {
  const programs = new Map<string, number>();
  for (const instruction of options.instructions) {
    programs.set(instruction.programAddress, (programs.get(instruction.programAddress) ?? 0) + 1);
  }
  console.log(`\n=== ${options.label} ===`);
  console.log(`cluster: ${runtime.cluster}`);
  console.log(`rpc: ${redactRpcUrl(runtime.rpcUrl)}${runtime.fallbackRpcUrl ? ` (fallback: ${redactRpcUrl(runtime.fallbackRpcUrl)})` : ""}`);
  console.log(`fee payer: ${options.feePayer.address}`);
  console.log(`firmantes: ${collectSignerAddresses(options.instructions, options.feePayer).join(", ")}`);
  console.log(
    `instrucciones: ${options.instructions.length} (${[...programs.entries()]
      .map(([program, count]) => `${count}× ${program}`)
      .join("; ")})`,
  );
  for (const line of options.details ?? []) console.log(`  - ${line}`);
}

export async function askForConfirmation(label: string): Promise<boolean> {
  if (!process.stdin.isTTY) {
    throw new Error(
      `La terminal no es interactiva. Revisá la simulación y relanzá con --yes para enviar o DRY_RUN=1 para solo simular (${label}).`,
    );
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(
      "¿Enviar esta transacción a Devnet? El blockhash vence en ~60–90 s. [y/N] ",
    );
    return ["y", "yes", "s", "si", "sí"].includes(answer.trim().toLowerCase());
  } finally {
    rl.close();
  }
}

/**
 * Firma, simula, muestra un resumen y recién entonces envía una transacción.
 * Con DRY_RUN=1 termina después de la simulación. Con --yes no pregunta.
 */
export async function executeTransaction(
  runtime: RpcRuntime,
  options: TxExecutionOptions,
): Promise<TxExecutionResult> {
  printTxSummary(runtime, options);

  const { value: latestBlockhash } = await rpcCall(runtime, `obtener blockhash para ${options.label}`, (rpc) =>
    rpc.getLatestBlockhash({ commitment: "confirmed" }).send(),
  );
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(options.feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) => appendTransactionMessageInstructions([...options.instructions], m),
  );
  const signed = await signTransactionMessageWithSigners(message as unknown as SignableTransactionMessage);
  const wireTransaction = getBase64EncodedWireTransaction(signed);
  const signature = getSignatureFromTransaction(signed);

  const simulation = await rpcCall(runtime, `simular ${options.label}`, (rpc) =>
    rpc.simulateTransaction(wireTransaction, {
      commitment: "confirmed",
      encoding: "base64",
      sigVerify: true,
    }).send(),
  );
  const result = simulation.value;
  const unitsConsumed = result.unitsConsumed ?? null;
  console.log(
    `simulación: ${result.err ? "ERROR" : "ok"}${unitsConsumed !== null ? ` · ${unitsConsumed} CUs` : ""}${result.fee ? ` · fee estimado ${formatSol(result.fee)}` : ""}`,
  );
  if (result.err) {
    const logs = result.logs?.length ? `\nlogs:\n${result.logs.join("\n")}` : "";
    throw new Error(`La simulación de ${options.label} falló: ${JSON.stringify(jsonSafe(result.err))}${logs}`);
  }

  if (runtime.dryRun) {
    console.log("DRY_RUN=1: simulación completada; no se envía ni se espera confirmación on-chain.");
    return {
      label: options.label,
      signature: null,
      solscan: null,
      dryRun: true,
      unitsConsumed,
      logs: result.logs ?? null,
    };
  }

  const confirmed = runtime.yes ? true : await askForConfirmation(options.label);
  if (!confirmed) {
    throw new Error(`Envío cancelado por el usuario (${options.label})`);
  }

  await rpcCall(runtime, `enviar ${options.label}`, (rpc) =>
    rpc.sendTransaction(wireTransaction, {
      encoding: "base64",
      preflightCommitment: "confirmed",
    }).send(),
  );
  await confirmSignature(runtime, signature, options.label);
  const url = solscanTxUrl(signature);
  console.log(`confirmada: ${url}`);
  return {
    label: options.label,
    signature,
    solscan: url,
    dryRun: false,
    unitsConsumed,
    logs: result.logs ?? null,
  };
}
