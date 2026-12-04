import { AuthVerifyRequest } from "@consorcios/shared/api/auth";
import { getAuthService } from "../../../container";
import { sessionCookieHeader } from "../../../http/cookies";
import { withApi } from "../../../http/withApi";

// POST /api/auth/verify — seguridad.md §2.3: verifica la firma SIWS,
// consume el nonce y emite el JWT en cookie `session` (httpOnly).
export const POST = withApi(
  {
    auth: "public",
    body: AuthVerifyRequest,
    rateLimit: { key: "auth", limit: 10, windowSec: 60 },
  },
  async ({ body }) => {
    const session = await getAuthService().verify(body);
    return Response.json(
      {
        data: {
          userId: session.userId,
          wallet: session.wallet,
          role: session.role,
        },
      },
      {
        status: 200,
        headers: {
          "set-cookie": sessionCookieHeader(session.token, session.cookie),
        },
      },
    );
  },
);
