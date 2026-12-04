import type { Address, KeyPairSigner } from "@solana/kit";
import {
  fetchMaybeCompanyAttestation,
  findAttestationPda,
  findConsortiumPda,
  getAttestCompanyInstructionAsync,
  getCreateConsortiumInstructionAsync,
  getDistributePaymentInstructionAsync,
  getReleaseFundInstructionAsync,
  getRefreshAttestationInstructionAsync,
  getSetOutcomeInstruction,
  getSignAndFundInstructionAsync,
  PROGRAM_ID,
  withOrderedRemainingAccounts,
  type Config,
} from "@consorcios/solana-client";

import {
  DEVNET_FEE_BPS,
  eventAuthorityPda,
  fetchConfig,
  getInitializeConfigInstructions,
  resolveUsdcMint,
} from "./lib/chain";
import { deployerKeypairPath, loadKeypairSigner } from "./lib/keypairs";
import { createRpcRuntime, parseCliOptions, rpcCall, type RpcRuntime } from "./lib/rpc";
import { findUsdcAta } from "./lib/token";
import { executeTransaction, type TxExecutionResult } from "./lib/tx";
import {
  formatUsdc,
  outFile,
  parseBigIntEnv,
  parseCsvBigIntsEnv,
  runMain,
  sha256Bytes,
  solscanAccountUrl,
  writeJsonAtomic,
} from "./lib/utils";
import {
  DEMO_ROLES,
  loadDemoWalletSigners,
  publicWallets,
  readDemoWalletsFile,
  type DemoRole,
} from "./lib/wallets";

const COMPANY_ROLES = ["pyme1", "pyme2", "pyme3"] as const;
type CompanyRole = (typeof COMPANY_ROLES)[number];

const SHARE_BPS: Record<CompanyRole, number> = { pyme1: 4_500, pyme2: 3_500, pyme3: 2_000 };
const FUND_AMOUNTS: Record<CompanyRole, bigint> = {
  pyme1: 45n * 1_000_000n,
  pyme2: 35n * 1_000_000n,
  pyme3: 20n * 1_000_000n,
};
const DEFAULT_PAYMENTS = [50_000n * 1_000_000n, 25_000n * 1_000_000n];

function nullResult(label: string): TxExecutionResult {
  return { label, signature: null, solscan: null, dryRun: true, unitsConsumed: null, logs: null };
}

/** En dry-run una simulación puede fallar porque la tx anterior no cambió el estado real; se registra y se sigue. */
async function step(runtime: RpcRuntime, options: Parameters<typeof executeTransaction>[1]): Promise<TxExecutionResult> {
  try {
    return await executeTransaction(runtime, options);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isSimulationFailure = message.startsWith(`La simulación de ${options.label} falló:`);
    if (!runtime.dryRun || !isSimulationFailure) throw error;
    console.warn(`[dry-run] ${options.label}: la simulación no pasó; se continúa solo para validar serialización/armado.`);
    console.warn(message);
    return nullResult(options.label);
  }
}

runMain("e2e-demo", async () => {
  const cli = parseCliOptions();
  const runtime = createRpcRuntime(cli);
  const demoFile = readDemoWalletsFile();
  const wallets = publicWallets(demoFile);
  const signers = await loadDemoWalletSigners(demoFile);
  const eventAuthority = await eventAuthorityPda();
  const usdcMint = resolveUsdcMint();
  const results: TxExecutionResult[] = [];

  // 1) Config: si falta, se inicializa con el attester burner de la demo.
  let configData: Config | null = null;
  let treasury: Address;
  const beforeConfig = await fetchConfig(runtime);
  if (beforeConfig.account.exists) {
    configData = beforeConfig.account.data;
    treasury = configData.treasury;
    console.log(`Config existente: ${beforeConfig.pda}`);
  } else {
    const admin = await loadKeypairSigner(deployerKeypairPath(), "admin/deployer para initialize_config");
    const setup = await getInitializeConfigInstructions({
      admin,
      attester: wallets.attester,
      usdcMint,
      treasuryOwner: admin.address,
      feeBps: DEVNET_FEE_BPS,
    });
    treasury = setup.treasury;
    results.push(
      await step(runtime, {
        label: "E2E · initialize_config",
        feePayer: admin,
        instructions: setup.instructions,
        details: [`attester demo: ${wallets.attester}`, `treasury ATA: ${treasury}`, `fee_bps: ${DEVNET_FEE_BPS}`],
      }),
    );
  }
  if (configData && configData.attester !== wallets.attester) {
    throw new Error(
      `Config usa otro attester (${configData.attester}) y e2e-demo firma con la burner attester (${wallets.attester}). ` +
        "Inicializá otra instancia o ajustá las wallets demo.",
    );
  }

  const now = Math.floor(Date.now() / 1000);
  const deadlineTs = now + 24 * 60 * 60;
  const attestationExpiresAt = now + 7 * 24 * 60 * 60;

  // 2) Attest de las 3 empresas. Si ya existe una attestation vigente se reutiliza.
  const attestationPdas = {} as Record<CompanyRole, Address>;
  for (const role of COMPANY_ROLES) {
    const authority = wallets[role];
    const [attestationPda] = await findAttestationPda(authority);
    attestationPdas[role] = attestationPda;
    const existing = await rpcCall(runtime, `leer attestation ${role}`, (rpc) =>
      fetchMaybeCompanyAttestation(rpc, attestationPda, { commitment: "confirmed" }),
    );
    if (existing.exists) {
      if (existing.data.revoked) {
        throw new Error(
          `La attestation de ${role} está revocada y refresh_attestation no la rehabilita en el programa actual. Usá nuevas burner wallets.`,
        );
      }
      if (existing.data.expiresAt <= BigInt(deadlineTs)) {
        const refresh = await getRefreshAttestationInstructionAsync({
          attester: signers.attester,
          authority,
          attestation: attestationPda,
          eventAuthority,
          program: PROGRAM_ID,
          rootHash: sha256Bytes(`hacka-devnet-root-${role}`),
          isLocal: true,
          expiresAt: attestationExpiresAt,
        });
        results.push(
          await step(runtime, {
            label: `E2E · refresh_attestation ${role}`,
            feePayer: signers.attester,
            instructions: [refresh],
            details: [`empresa: ${role} · ${authority}`, `attestation PDA: ${attestationPda}`, `nueva expiración: ${new Date(attestationExpiresAt * 1000).toISOString()}`],
          }),
        );
        continue;
      }
      if (existing.data.issuer !== wallets.attester) {
        throw new Error(
          `La attestation de ${role} fue emitida por ${existing.data.issuer}, no por la attester burner ${wallets.attester}. Usá nuevas burner wallets.`,
        );
      }
      console.log(`${role}: attestation vigente reutilizada (${attestationPda}).`);
      continue;
    }
    const instruction = await getAttestCompanyInstructionAsync({
      attester: signers.attester,
      authority,
      eventAuthority,
      program: PROGRAM_ID,
      rootHash: sha256Bytes(`hacka-devnet-root-${role}`),
      cuitCommitment: sha256Bytes(`hacka-devnet-cuit-${role}`),
      isLocal: true,
      expiresAt: attestationExpiresAt,
    });
    results.push(
      await step(runtime, {
        label: `E2E · attest_company ${role}`,
        feePayer: signers.attester,
        instructions: [instruction],
        details: [`empresa: ${role} · ${authority}`, `attestation PDA: ${attestationPda}`, `expira: ${new Date(attestationExpiresAt * 1000).toISOString()}`],
      }),
    );
  }

  // 3) create_consortium con 45/35/20 y reserve_bps=0 (comportamiento P0).
  const consortiumId = parseBigIntEnv("CONSORTIUM_ID", BigInt(now));
  const [consortiumPda] = await findConsortiumPda(wallets.pyme1, consortiumId);
  const members = COMPANY_ROLES.map((role) => ({
    authority: wallets[role],
    shareBps: SHARE_BPS[role],
    fundAmount: FUND_AMOUNTS[role],
  }));
  const createInstruction = await getCreateConsortiumInstructionAsync({
    creator: signers.pyme1,
    consortium: consortiumPda,
    usdcMint,
    eventAuthority,
    program: PROGRAM_ID,
    id: consortiumId,
    members,
    representativeIndex: 0,
    contractHash: sha256Bytes(`hacka-demo-contract-${consortiumId}`),
    tenderRefHash: sha256Bytes("hacka-demo-tender-olaroz-cauchari"),
    deadlineTs,
    reserveBps: 0,
    expensePayees: [],
  });
  const createWithRemaining = withOrderedRemainingAccounts(
    createInstruction,
    COMPANY_ROLES.map((role) => attestationPdas[role]),
    { writable: false },
  );
  results.push(
    await step(runtime, {
      label: "E2E · create_consortium",
      feePayer: signers.pyme1,
      instructions: [createWithRemaining],
      details: [
        `consortium PDA: ${consortiumPda}`,
        `id: ${consortiumId}`,
        "socios: pyme1 45% · pyme2 35% · pyme3 20%",
        `fondos: ${COMPANY_ROLES.map((role) => `${role} ${formatUsdc(FUND_AMOUNTS[role])}`).join(" · ")}`,
        `deadline: ${new Date(deadlineTs * 1000).toISOString()}`,
        "reserve_bps: 0",
      ],
    }),
  );

  // 4) 3× sign_and_fund.
  for (const role of COMPANY_ROLES) {
    const memberAta = await findUsdcAta(wallets[role], usdcMint);
    const instruction = await getSignAndFundInstructionAsync({
      member: signers[role],
      consortium: consortiumPda,
      usdcMint,
      memberAta,
      eventAuthority,
      program: PROGRAM_ID,
    });
    results.push(
      await step(runtime, {
        label: `E2E · sign_and_fund ${role}`,
        feePayer: signers[role],
        instructions: [instruction],
        details: [`member ATA: ${memberAta}`, `aporte: ${formatUsdc(FUND_AMOUNTS[role])}`],
      }),
    );
  }

  // 5) set_outcome(true), firmado por pyme1 (representante).
  const outcomeInstruction = getSetOutcomeInstruction({
    representative: signers.pyme1,
    consortium: consortiumPda,
    eventAuthority,
    program: PROGRAM_ID,
    awarded: true,
  });
  results.push(
    await step(runtime, {
      label: "E2E · set_outcome(true)",
      feePayer: signers.pyme1,
      instructions: [outcomeInstruction],
      details: [`representative: ${wallets.pyme1}`],
    }),
  );

  // 6) distribute_payment ×2 desde la minera.
  const paymentAmounts = parseCsvBigIntsEnv("E2E_PAYMENT_AMOUNTS", DEFAULT_PAYMENTS);
  if (paymentAmounts.length !== 2) {
    throw new Error("E2E_PAYMENT_AMOUNTS debe tener exactamente 2 montos en unidades base (CSV)");
  }
  const payerAta = await findUsdcAta(wallets.minera, usdcMint);
  const memberAtas = await Promise.all(COMPANY_ROLES.map((role) => findUsdcAta(wallets[role], usdcMint)));
  const referenceHashes: Uint8Array[] = [];
  for (const [index, amount] of paymentAmounts.entries()) {
    const referenceHash = sha256Bytes(`hacka-demo-payment-${consortiumId}-${index + 1}`);
    referenceHashes.push(referenceHash);
    const instruction = await getDistributePaymentInstructionAsync({
      payer: signers.minera,
      consortium: consortiumPda,
      usdcMint,
      payerAta,
      treasury,
      eventAuthority,
      program: PROGRAM_ID,
      amount,
      referenceHash,
    });
    const withMembers = withOrderedRemainingAccounts(instruction, memberAtas, { writable: true });
    results.push(
      await step(runtime, {
        label: `E2E · distribute_payment ${index + 1}`,
        feePayer: signers.minera,
        instructions: [withMembers],
        details: [
          `amount: ${formatUsdc(amount)}`,
          `payer ATA minera: ${payerAta}`,
          `treasury: ${treasury}`,
          `split neto esperado: 45/35/20 con remanente al último (fee ${DEVNET_FEE_BPS} bps, reserve 0)`,
        ],
      }),
    );
  }

  // 7) release_fund. Como quedó Awarded, debe firmar el representative.
  const releaseInstruction = await getReleaseFundInstructionAsync({
    executor: signers.pyme1,
    consortium: consortiumPda,
    usdcMint,
    eventAuthority,
    program: PROGRAM_ID,
  });
  const releaseWithMembers = withOrderedRemainingAccounts(releaseInstruction, memberAtas, { writable: true });
  results.push(
    await step(runtime, {
      label: "E2E · release_fund",
      feePayer: signers.pyme1,
      instructions: [releaseWithMembers],
      details: ["devuelve depósitos del fund vault y reparte cualquier saldo de reserve vault por bps"],
    }),
  );

  const report = {
    cluster: "devnet",
    dryRun: runtime.dryRun,
    programId: PROGRAM_ID,
    usdcMint,
    consortium: {
      pda: consortiumPda,
      solscan: solscanAccountUrl(consortiumPda),
      id: consortiumId,
      creator: wallets.pyme1,
      representative: wallets.pyme1,
      deadlineTs,
      members,
      reserveBps: 0,
    },
    attestations: Object.fromEntries(
      COMPANY_ROLES.map((role) => [role, { pda: attestationPdas[role], solscan: solscanAccountUrl(attestationPdas[role]) }]),
    ),
    wallets: Object.fromEntries(DEMO_ROLES.map((role: DemoRole) => [role, wallets[role]])),
    payments: paymentAmounts.map((amount, index) => ({
      amount: amount.toString(),
      referenceHash: `0x${Buffer.from(referenceHashes[index] ?? []).toString("hex")}`,
    })),
    transactions: results.map((result) => ({
      label: result.label,
      signature: result.signature,
      solscan: result.solscan,
      dryRun: result.dryRun,
      unitsConsumed: result.unitsConsumed?.toString() ?? null,
    })),
    finishedAt: new Date().toISOString(),
  };
  writeJsonAtomic(outFile("last-run.json"), report);
  console.log(`\nReporte E2E: ${outFile("last-run.json")}`);
  console.log(`Consortium: ${solscanAccountUrl(consortiumPda)}`);
});
