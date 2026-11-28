import { getCompanyService, getDocumentService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import {
  CompanyIdParams,
  UpdateCompanyRequest,
} from "@/shared/api/companies";

export const GET = withApi(
  { auth: "user", params: CompanyIdParams },
  async ({ session, params }) => {
    const profile = await getCompanyService().getPublicProfile(
      params.id,
      session,
    );
    const rootHash = await getDocumentService().currentRootHash(params.id);
    return { ...profile, rootHash };
  },
);

export const PATCH = withApi(
  { auth: "user", params: CompanyIdParams, body: UpdateCompanyRequest },
  async ({ session, params, body }) =>
    getCompanyService().update(params.id, body, session!),
);
