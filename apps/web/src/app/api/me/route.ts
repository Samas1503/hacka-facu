import { getCompaniesStore, getUsersStore } from "@/server/container";
import { withApi } from "@/server/http/withApi";

// GET /api/me — usuario autenticado y sus empresas.
export const GET = withApi({ auth: "user" }, async ({ session }) => {
  const [user, memberships] = await Promise.all([
    getUsersStore().findById(session!.userId),
    getCompaniesStore().listByUser(session!.userId),
  ]);
  return {
    userId: session!.userId,
    wallet: session!.wallet,
    role: session!.role,
    displayName: user?.displayName ?? null,
    isDemoMinera: user?.isDemoMinera ?? false,
    companies: memberships.map(({ company, role }) => ({
      id: company.id,
      legalName: company.legalName,
      role,
      status: company.status,
    })),
  };
});
