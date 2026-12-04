import { describe, expect, it } from "vitest";

import { SolanaTokenFaucet } from "./solana-faucet";

// Sin red: solo caminos que no llegan al RPC.
describe("SolanaTokenFaucet", () => {
  const rpcUrl = "http://127.0.0.1:1";

  it("sin mint o sin mint authority → not_configured", async () => {
    const wallet = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";
    expect(await new SolanaTokenFaucet({ rpcUrl }).mintUsdc(wallet, BigInt(1))).toEqual({
      status: "not_configured",
    });
    expect(
      await new SolanaTokenFaucet({ rpcUrl, usdcMint: wallet }).mintUsdc(wallet, BigInt(1)),
    ).toEqual({ status: "not_configured" });
  });

  it("secreto inválido → error genérico que no incluye el secreto", async () => {
    const secret = "NoEsUnaClaveValida0000";
    const f = new SolanaTokenFaucet({
      rpcUrl,
      usdcMint: "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin",
      mintAuthoritySecret: secret,
    });
    const err = await f
      .mintUsdc("9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin", BigInt(1))
      .catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain(secret);
  });
});
