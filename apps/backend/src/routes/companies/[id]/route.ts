import {
  getAttestationService,
  getCompanyService,
  getDocumentService,
} from "../../../container";
import { withApi } from "../../../http/withApi";
import {
  CompanyIdParams,
  UpdateCompanyRequest,
} from "@consorcios/shared/api/companies";

export const GET = withApi(
  { auth: "user", params: CompanyIdParams },
  async ({ session, params }) => {
    const profile = await getCompanyService().getPublicProfile(
      params.id,
      session,
    );
    const [rootHash, attestation] = await Promise.all([
      getDocumentService().currentRootHash(params.id),
      getAttestationService().summary(params.id),
    ]);
    return { ...profile, attestation, rootHash };
  },
);

export const PATCH = withApi(
  { auth: "user", params: CompanyIdParams, body: UpdateCompanyRequest },
  async ({ session, params, body }) =>
    getCompanyService().update(params.id, body, session!),
);
