import { getAttestationService, getCompanyService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import {
  CreateCompanyRequest,
  ListCompaniesQuery,
} from "@hacka/shared/api/companies";

// runtime nodejs por defecto; `cacheComponents` no admite `export const runtime`.

export const POST = withApi(
  { auth: "user", body: CreateCompanyRequest },
  async ({ session, body }) =>
    getCompanyService().create(session!.userId, body),
);

export const GET = withApi(
  { auth: "user", query: ListCompaniesQuery },
  async ({ query }) => {
    const page = await getCompanyService().list(query);
    // La Sala de Armado necesita el estado/vencimiento de la attestation para
    // habilitar la creación on-chain; el detalle ya lo exponía y el listado
    // quedó atrás (TODO #16). Lo completamos acá sin revelar datos extra.
    const items = await Promise.all(
      page.items.map(async (company) => ({
        ...company,
        attestation: await getAttestationService().summary(company.id),
      })),
    );
    return { ...page, items };
  },
);
