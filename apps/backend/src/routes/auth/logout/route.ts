import { SessionManager } from "../../../auth/session-manager";
import { clearSessionCookieHeader } from "../../../http/cookies";
import { withApi } from "../../../http/withApi";

// POST /api/auth/logout — borra la cookie de sesión.
export const POST = withApi({ auth: "public" }, async () => {
  return Response.json(
    { data: { ok: true } },
    {
      status: 200,
      headers: {
        "set-cookie": clearSessionCookieHeader(
          new SessionManager().cookieOptions,
        ),
      },
    },
  );
});
