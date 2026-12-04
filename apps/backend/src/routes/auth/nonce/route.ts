import { AuthNonceQuery } from "@consorcios/shared/api/auth";
import { getAuthService } from "../../../container";
import { withApi } from "../../../http/withApi";

// GET /api/auth/nonce?wallet=<base58> — seguridad.md §2.1
export const GET = withApi(
  {
    auth: "public",
    query: AuthNonceQuery,
    rateLimit: { key: "auth", limit: 10, windowSec: 60 },
  },
  async ({ query }) => {
    return getAuthService().issueNonce(query.wallet);
  },
);
