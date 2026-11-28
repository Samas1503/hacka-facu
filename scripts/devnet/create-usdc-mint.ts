import { getCreateAccountInstruction } from "@solana-program/system";
import {
  fetchMaybeMint,
  getInitializeMint2Instruction,
  getMintSize,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";

import { keypairPathFromEnv, deployerKeypairPath, loadKeypairSigner, loadOrCreateKeypair } from "./lib/keypairs";
import { createRpcRuntime, parseCliOptions, rpcCall } from "./lib/rpc";
import { executeTransaction } from "./lib/tx";
import { ensureOutDir, formatSol, outFile, runMain, USDC_DECIMALS, writeJsonAtomic } from "./lib/utils";

runMain("create-usdc-mint", async () => {
  const cli = parseCliOptions();
  const runtime = createRpcRuntime(cli);
  ensureOutDir();

  const payerPath = deployerKeypairPath();
  const payer = await loadKeypairSigner(payerPath, "deployer/payer");
  const authorityPath = keypairPathFromEnv("USDC_MINT_AUTHORITY_KEYPAIR", "hacka-usdc-mint-authority.json");
  const authority = await loadOrCreateKeypair(authorityPath, "mint authority USDC-test");
  const mintPath = process.env.USDC_MINT_KEYPAIR ?? outFile("usdc-mint-keypair.json");
  const mint = await loadOrCreateKeypair(mintPath, "mint USDC-test");

  const existing = await rpcCall(runtime, "leer mint USDC-test", (rpc) =>
    fetchMaybeMint(rpc, mint.signer.address, { commitment: "confirmed" }),
  );
  if (existing.exists) {
    if (existing.data.decimals !== USDC_DECIMALS) {
      throw new Error(
        `La cuenta ${mint.signer.address} ya existe pero tiene ${existing.data.decimals} decimales, no ${USDC_DECIMALS}.`,
      );
    }
    const onchainAuthority = existing.data.mintAuthority;
    if (onchainAuthority.__option !== "Some" || onchainAuthority.value !== authority.signer.address) {
      throw new Error(
        `La cuenta ${mint.signer.address} ya existe pero su mint authority on-chain no coincide con ${authority.signer.address}. ` +
          "Configurá USDC_MINT_AUTHORITY_KEYPAIR/USDC_MINT_AUTHORITY_SECRET con la authority real o usá otro USDC_MINT_KEYPAIR.",
      );
    }
    console.log(`USDC-test ya existe: ${mint.signer.address}`);
    writeJsonAtomic(outFile("usdc-mint.json"), {
      cluster: "devnet",
      mint: mint.signer.address,
      mintAuthority: authority.signer.address,
      decimals: USDC_DECIMALS,
      alreadyExisted: true,
      updatedAt: new Date().toISOString(),
    });
    console.log(`mint authority: ${authority.signer.address}`);
    console.log(`metadata: ${outFile("usdc-mint.json")}`);
    return;
  }

  const rent = await rpcCall(runtime, "calcular rent del mint", (rpc) =>
    rpc.getMinimumBalanceForRentExemption(BigInt(getMintSize()), { commitment: "confirmed" }).send(),
  );
  const createAccount = getCreateAccountInstruction({
    payer,
    newAccount: mint.signer,
    lamports: rent,
    space: getMintSize(),
    programAddress: TOKEN_PROGRAM_ADDRESS,
  });
  const initializeMint = getInitializeMint2Instruction({
    mint: mint.signer.address,
    decimals: USDC_DECIMALS,
    mintAuthority: authority.signer.address,
  });

  const result = await executeTransaction(runtime, {
    label: "Crear mint USDC-test",
    feePayer: payer,
    instructions: [createAccount, initializeMint],
    details: [
      `mint nuevo: ${mint.signer.address}`,
      `mint authority: ${authority.signer.address} (secreto en ${authority.path})`,
      `decimales: ${USDC_DECIMALS}`,
      `rent aproximado: ${formatSol(rent)}`,
    ],
  });

  const metadata = {
    cluster: "devnet",
    mint: mint.signer.address,
    mintAuthority: authority.signer.address,
    decimals: USDC_DECIMALS,
    signature: result.signature,
    solscan: result.solscan,
    dryRun: result.dryRun,
    updatedAt: new Date().toISOString(),
  };
  writeJsonAtomic(outFile(result.dryRun ? "usdc-mint.dry-run.json" : "usdc-mint.json"), metadata);

  console.log(`\nUSDC_MINT=${mint.signer.address}`);
  console.log(`mint authority pubkey: ${authority.signer.address}`);
  console.log(`mint authority secret: guardado en ${authority.path} (no se imprime; copiarlo a USDC_MINT_AUTHORITY_SECRET en el backend)`);
  if (authority.created) console.log("Se generó una mint authority nueva porque no existía el archivo.");
});
