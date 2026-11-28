import type { TokenFaucet, UsdcMintResult } from "@/server/ports/token-faucet";

/** Fake para tests y dev sin RPC: no toca la red. */
export class FakeTokenFaucet implements TokenFaucet {
  readonly calls: Array<{ kind: "sol" | "usdc"; wallet: string; amount: bigint }> = [];
  private n = 0;

  constructor(
    private readonly opts: { usdcConfigured?: boolean; failSol?: boolean } = {},
  ) {}

  async airdropSol(wallet: string, lamports: bigint): Promise<string> {
    this.calls.push({ kind: "sol", wallet, amount: lamports });
    if (this.opts.failSol) throw new Error("airdrop rechazado (fake)");
    return `FakeSolAirdrop${++this.n}`;
  }

  async mintUsdc(wallet: string, amount: bigint): Promise<UsdcMintResult> {
    if (this.opts.usdcConfigured === false) return { status: "not_configured" };
    this.calls.push({ kind: "usdc", wallet, amount });
    return { status: "ok", signature: `FakeUsdcMint${++this.n}` };
  }
}
