import { getCompanyService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import {
  CreateCompanyRequest,
  ListCompaniesQuery,
} from "@/shared/api/companies";

// runtime nodejs por defecto; `cacheComponents` no admite `export const runtime`.

export const POST = withApi(
  { auth: "user", body: CreateCompanyRequest },
  async ({ session, body }) =>
    getCompanyService().create(session!.userId, body),
);

export const GET = withApi(
  { auth: "user", query: ListCompaniesQuery },
  async ({ query }) => getCompanyService().list(query),
);
