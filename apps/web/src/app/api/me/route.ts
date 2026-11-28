import { getUsersStore } from "@/server/container";
import { withApi } from "@/server/http/withApi";

// GET /api/me — usuario autenticado. companies llega con #6/#15.
export const GET = withApi({ auth: "user" }, async ({ session }) => {
  const user = await getUsersStore().findById(session!.userId);
  return {
    userId: session!.userId,
    wallet: session!.wallet,
    role: session!.role,
    displayName: user?.displayName ?? null,
    isDemoMinera: user?.isDemoMinera ?? false,
    companies: [], // TODO(#6/#15): companies del usuario via repos
  };
});
