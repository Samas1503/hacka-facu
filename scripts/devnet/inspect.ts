import { existsSync, readFileSync } from "node:fs";

import type { Address } from "@solana/kit";
import {
  ConsortiumStatus,
  fetchMaybeConfig,
  fetchMaybeConsortium,
  findAttestationPda,
  findConfigPda,
  findConsortiumPda,
  findFundVaultPda,
  findReserveVaultPda,
  PROGRAM_ID,
} from "@consorcios/solana-client";

import { asAddress } from "./lib/keypairs";
import { createRpcRuntime, parseCliOptions, rpcCall } from "./lib/rpc";
import { fetchUsdcBalance, findUsdcAta } from "./lib/token";
import { formatUsdc, jsonSafe, outFile, runMain, solscanAccountUrl } from "./lib/utils";

function argValue(name: string): string | undefined {
  const direct = process.argv.find((arg) => arg.startsWith(`${name}=`));
  if (direct) return direct.slice(name.length + 1);
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function consortiumFromLastRun(): Address | null {
  const path = outFile("last-run.json");
  if (!existsSync(path)) return null;
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8")) as { consortium?: { pda?: string } };
    return parsed.consortium?.pda ? asAddress(parsed.consortium.pda, "consortium.pda en last-run.json") : null;
  } catch {
    return null;
  }
}

function statusName(status: ConsortiumStatus): string {
  return ConsortiumStatus[status] ?? String(status);
}

runMain("inspect", async () => {
  const cli = parseCliOptions();
  const runtime = createRpcRuntime(cli);
  let consortiumAddress: Address | null = null;
  const explicit = argValue("--consortium");
  const creator = argValue("--creator");
  const id = argValue("--id");
  if (explicit) {
    consortiumAddress = asAddress(explicit, "--consortium");
  } else if (creator && id) {
    consortiumAddress = (await findConsortiumPda(asAddress(creator, "--creator"), BigInt(id)))[0];
  } else {
    consortiumAddress = consortiumFromLastRun();
  }
  if (!consortiumAddress) {
    throw new Error(
      "Indicá --consortium <address> o --creator <address> --id <u64>. También podés correr e2e-demo para usar out/last-run.json.",
    );
  }

  const consortiumAccount = await rpcCall(runtime, "leer consortium", (rpc) =>
    fetchMaybeConsortium(rpc, consortiumAddress as Address, { commitment: "confirmed" }),
  );
  if (!consortiumAccount.exists) {
    throw new Error(`No existe el consortium ${consortiumAddress} en Devnet`);
  }
  const consortium = consortiumAccount.data;
  const mint = consortium.mint;
  const [fundVault] = await findFundVaultPda(consortiumAddress);
  const [reserveVault] = await findReserveVaultPda(consortiumAddress);
  const [configPda] = await findConfigPda();
  const configAccount = await rpcCall(runtime, "leer Config", (rpc) =>
    fetchMaybeConfig(rpc, configPda, { commitment: "confirmed" }),
  );

  const members = await Promise.all(
    consortium.members.map(async (member) => {
      const ata = await findUsdcAta(member.authority, mint);
      const [attestationPda] = await findAttestationPda(member.authority);
      return {
        authority: member.authority,
        shareBps: member.shareBps,
        fundAmount: member.fundAmount,
        fundAmountFormatted: formatUsdc(member.fundAmount),
        deposited: member.deposited,
        depositedFormatted: formatUsdc(member.deposited),
        signed: member.signed,
        ata,
        ataBalance: await rpcCall(runtime, `balance ATA ${member.authority}`, (rpc) => fetchUsdcBalance(rpc, ata)),
        attestationPda,
      };
    }),
  );
  const treasury = configAccount.exists ? configAccount.data.treasury : null;
  const report = {
    cluster: runtime.cluster,
    programId: PROGRAM_ID,
    consortium: {
      address: consortiumAddress,
      solscan: solscanAccountUrl(consortiumAddress),
      ...(jsonSafe(consortium) as Record<string, unknown>),
      statusName: statusName(consortium.status),
      deadlineIso: new Date(Number(consortium.deadlineTs) * 1000).toISOString(),
    },
    config: configAccount.exists
      ? {
          address: configPda,
          solscan: solscanAccountUrl(configPda),
          ...(jsonSafe(configAccount.data) as Record<string, unknown>),
          treasuryBalance: treasury ? await rpcCall(runtime, "balance treasury", (rpc) => fetchUsdcBalance(rpc, treasury)) : null,
        }
      : { address: configPda, exists: false },
    vaults: {
      fundVault: {
        address: fundVault,
        solscan: solscanAccountUrl(fundVault),
        balance: await rpcCall(runtime, "balance fund vault", (rpc) => fetchUsdcBalance(rpc, fundVault)),
      },
      reserveVault: {
        address: reserveVault,
        solscan: solscanAccountUrl(reserveVault),
        balance: await rpcCall(runtime, "balance reserve vault", (rpc) => fetchUsdcBalance(rpc, reserveVault)),
      },
    },
    members,
    inspectedAt: new Date().toISOString(),
  };
  console.log(JSON.stringify(jsonSafe(report), null, 2));
});
