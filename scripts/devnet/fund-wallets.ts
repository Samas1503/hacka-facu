import { loadMintAuthority, resolveUsdcMint } from "./lib/chain";
import { deployerKeypairPath, loadKeypairSigner } from "./lib/keypairs";
import { createRpcRuntime, parseCliOptions, requestAirdropAndConfirm, rpcCall } from "./lib/rpc";
import { fetchUsdcBalance, getCreateUsdcAtaIdempotentInstruction, getMintUsdcInstruction } from "./lib/token";
import { askForConfirmation, executeTransaction } from "./lib/tx";
import {
  formatSol,
  formatUsdc,
  outFile,
  parseBigIntEnv,
  runMain,
  solscanTxUrl,
  writeJsonAtomic,
} from "./lib/utils";
import { DEMO_ROLES, demoWalletsPath, generateDemoWalletsFileIfMissing } from "./lib/wallets";

const DEFAULT_SOL_TARGET = 1_000_000_000n; // 1 SOL
const DEFAULT_USDC_TARGET = 100_000n * 1_000_000n; // 100.000 USDC-test

runMain("fund-wallets", async () => {
  const cli = parseCliOptions();
  const runtime = createRpcRuntime(cli);
  const walletsPath = demoWalletsPath();
  const generated = await generateDemoWalletsFileIfMissing(walletsPath);
  const wallets = generated.wallets;
  console.log(`${generated.created ? "Generé" : "Usando"} ${walletsPath} (contiene secretos burner; está gitignored).`);
  for (const role of DEMO_ROLES) console.log(`${role}: ${wallets[role]}`);

  const payer = await loadKeypairSigner(deployerKeypairPath(), "deployer/payer");
  const mintAuthority = await loadMintAuthority();
  const usdcMint = resolveUsdcMint();
  const solTarget = parseBigIntEnv("SOL_TARGET_LAMPORTS", DEFAULT_SOL_TARGET);
  const usdcTarget = parseBigIntEnv("USDC_TARGET_BALANCE", DEFAULT_USDC_TARGET);

  const report: Record<string, unknown> = {
    cluster: "devnet",
    walletsFile: walletsPath,
    usdcMint,
    solTargetLamports: solTarget,
    usdcTargetBaseUnits: usdcTarget,
    startedAt: new Date().toISOString(),
    wallets: {},
    dryRun: runtime.dryRun,
  };
  const walletReport = report.wallets as Record<string, unknown>;

  for (const role of DEMO_ROLES) {
    const wallet = wallets[role];
    const roleReport: Record<string, unknown> = { wallet };
    walletReport[role] = roleReport;

    const balance = await rpcCall(runtime, `balance SOL ${role}`, (rpc) =>
      rpc.getBalance(wallet, { commitment: "confirmed" }).send(),
    );
    roleReport.solBefore = balance.value.toString();
    if (balance.value < solTarget) {
      console.log(`\n=== Airdrop SOL ${role} ===`);
      console.log(`wallet: ${wallet}`);
      console.log(`balance actual: ${formatSol(balance.value)} · objetivo mínimo: ${formatSol(solTarget)}`);
      if (runtime.dryRun) {
        console.log("DRY_RUN=1: no se ejecuta requestAirdrop.");
        roleReport.solAirdrop = "dry-run";
      } else {
        const confirmed = runtime.yes ? true : await askForConfirmation(`airdrop de SOL para ${role}`);
        if (!confirmed) throw new Error(`Envío cancelado por el usuario (airdrop ${role})`);
        const signature = await requestAirdropAndConfirm(runtime, wallet, solTarget);
        roleReport.solAirdrop = { signature, solscan: solscanTxUrl(signature) };
        console.log(`airdrop confirmado: ${solscanTxUrl(signature)}`);
      }
    } else {
      console.log(`${role}: ya tiene ${formatSol(balance.value)}; no hace falta airdrop.`);
      roleReport.solAirdrop = "skip-sufficient-balance";
    }

    const { ata, instruction: createAta } = await getCreateUsdcAtaIdempotentInstruction(payer, wallet, usdcMint);
    const tokenBalance = await rpcCall(runtime, `balance USDC ${role}`, (rpc) => fetchUsdcBalance(rpc, ata));
    roleReport.usdcAta = ata;
    roleReport.usdcBefore = tokenBalance?.toString() ?? null;
    const missing = tokenBalance === null ? usdcTarget : usdcTarget - tokenBalance;
    if (missing <= 0n) {
      console.log(`${role}: ya tiene ${formatUsdc(tokenBalance ?? 0n)}; no hace falta mintear.`);
      roleReport.usdcMint = "skip-sufficient-balance";
      continue;
    }

    const instructions = [
      ...(tokenBalance === null ? [createAta] : []),
      getMintUsdcInstruction(usdcMint, ata, mintAuthority, missing),
    ];
    const result = await executeTransaction(runtime, {
      label: `Fondear USDC-test ${role}`,
      feePayer: payer,
      instructions,
      details: [
        `wallet: ${wallet}`,
        `ATA: ${ata}`,
        `mint: ${usdcMint}`,
        `balance actual: ${tokenBalance === null ? "sin ATA" : formatUsdc(tokenBalance)}`,
        `a mintear: ${formatUsdc(missing)}`,
        `objetivo: ${formatUsdc(usdcTarget)}`,
      ],
    });
    roleReport.usdcMint = {
      signature: result.signature,
      solscan: result.solscan,
      amount: missing.toString(),
      dryRun: result.dryRun,
    };
  }

  report.finishedAt = new Date().toISOString();
  writeJsonAtomic(outFile("fund-wallets-last-run.json"), report);
  console.log(`\nReporte: ${outFile("fund-wallets-last-run.json")}`);
  console.log("Recordá copiar solo las pubkeys al seed/BD; las secretKeys son burner y nunca se imprimen.");
});
