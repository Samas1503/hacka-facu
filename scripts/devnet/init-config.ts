import { existsSync } from "node:fs";

import type { Address } from "@solana/kit";

import {
  configMatches,
  DEVNET_FEE_BPS,
  fetchConfig,
  getInitializeConfigInstructions,
  resolveUsdcMint,
} from "./lib/chain";
import {
  asAddress,
  deployerKeypairPath,
  keypairPathFromEnv,
  loadKeypairSigner,
} from "./lib/keypairs";
import { createRpcRuntime, parseCliOptions } from "./lib/rpc";
import { executeTransaction } from "./lib/tx";
import { jsonSafe, outFile, runMain, solscanAccountUrl, writeJsonAtomic } from "./lib/utils";
import { demoWalletsPath, readDemoWalletsFile } from "./lib/wallets";

async function resolveAttesterPubkey(): Promise<{ attester: Address; source: string }> {
  if (process.env.ATTESTER_PUBKEY) {
    return { attester: asAddress(process.env.ATTESTER_PUBKEY, "ATTESTER_PUBKEY"), source: "ATTESTER_PUBKEY" };
  }
  const keypairPath = keypairPathFromEnv("ATTESTER_KEYPAIR", "hacka-attester.json");
  if (process.env.ATTESTER_KEYPAIR || existsSync(keypairPath)) {
    const signer = await loadKeypairSigner(keypairPath, "attester backend");
    return { attester: signer.address, source: `ATTESTER_KEYPAIR (${keypairPath})` };
  }
  const demoPath = demoWalletsPath();
  if (existsSync(demoPath)) {
    const demo = readDemoWalletsFile(demoPath);
    return { attester: asAddress(demo.attester, "attester en demo-wallets.json"), source: demoPath };
  }
  throw new Error(
    "Falta la pubkey del attester backend. Configurá ATTESTER_PUBKEY, ATTESTER_KEYPAIR o generá demo-wallets.json.",
  );
}

runMain("init-config", async () => {
  const cli = parseCliOptions();
  const runtime = createRpcRuntime(cli);
  const adminPath = deployerKeypairPath();
  const admin = await loadKeypairSigner(adminPath, "admin/deployer");
  const usdcMint = resolveUsdcMint();
  const { attester, source } = await resolveAttesterPubkey();
  const treasuryOwner = process.env.TREASURY_OWNER
    ? asAddress(process.env.TREASURY_OWNER, "TREASURY_OWNER")
    : admin.address;

  const setup = await getInitializeConfigInstructions({
    admin,
    attester,
    usdcMint,
    treasuryOwner,
    feeBps: DEVNET_FEE_BPS,
  });

  const { pda, account } = await fetchConfig(runtime);
  if (account.exists) {
    const current = account.data;
    const matches = configMatches(current, {
      attester,
      usdcMint,
      treasury: setup.treasury,
      feeBps: DEVNET_FEE_BPS,
    });
    console.log(`Config ya está inicializada en ${pda}; no se envía otra transacción.`);
    console.log(JSON.stringify(jsonSafe(current), null, 2));
    if (!matches) {
      console.warn(
        "AVISO: la Config on-chain no coincide con los valores esperados de esta ejecución. " +
          "initialize_config es idempotente y no la modifica; revisá si hace falta update_config manual.",
      );
    }
    console.log(`Solscan: ${solscanAccountUrl(pda)}`);
    return;
  }

  const result = await executeTransaction(runtime, {
    label: "Inicializar Config del programa",
    feePayer: admin,
    instructions: setup.instructions,
    details: [
      `programa: ${solscanAccountUrl("4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ")}`,
      `attester: ${attester} (${source})`,
      `usdc mint: ${usdcMint}`,
      `treasury ATA: ${setup.treasury} (owner ${treasuryOwner})`,
      `fee_bps: ${DEVNET_FEE_BPS} (0,50%)`,
    ],
  });

  writeJsonAtomic(outFile("init-config-last-run.json"), {
    cluster: "devnet",
    configPda: pda,
    attester,
    usdcMint,
    treasury: setup.treasury,
    treasuryOwner,
    feeBps: DEVNET_FEE_BPS,
    signature: result.signature,
    solscan: result.solscan,
    dryRun: result.dryRun,
    updatedAt: new Date().toISOString(),
  });
  console.log(`Config PDA: ${pda}`);
});
