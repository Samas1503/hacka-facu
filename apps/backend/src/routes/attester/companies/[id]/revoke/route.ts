import { getAttestationService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import {
  AttesterCompanyParams,
  RevokeCompanyRequest,
} from "@consorcios/shared/api/attester";

export const POST = withApi(
  { auth: "attester", params: AttesterCompanyParams, body: RevokeCompanyRequest },
  async ({ session, params, body }) =>
    getAttestationService().revoke(params.id, body.reason, {
      userId: session!.userId,
      wallet: session!.wallet,
    }),
);
