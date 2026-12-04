import { getFaucetService } from "../../../container";
import { withApi } from "../../../http/withApi";
import { FAUCET_RATE_LIMIT } from "../../../services/faucet.service";

// POST /api/devnet/faucet — body vacío: usa la wallet de la sesión. Solo Devnet.
export const POST = withApi(
  { auth: "user", rateLimit: FAUCET_RATE_LIMIT },
  async ({ session }) => getFaucetService().drip(session!.wallet, session!.userId),
);
