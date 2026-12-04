import { getAttestationService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import {
  AttesterCompanyParams,
  RejectCompanyRequest,
} from "@consorcios/shared/api/attester";

export const POST = withApi(
  { auth: "attester", params: AttesterCompanyParams, body: RejectCompanyRequest },
  async ({ session, params, body }) =>
    getAttestationService().reject(params.id, body.reason, {
      userId: session!.userId,
      wallet: session!.wallet,
    }),
);
