import { getAttestationService } from "../../../../../container";
import { withApi } from "../../../../../http/withApi";
import { AttesterCompanyParams } from "@consorcios/shared/api/attester";

export const POST = withApi(
  { auth: "attester", params: AttesterCompanyParams },
  async ({ session, params }) =>
    getAttestationService().approve(params.id, {
      userId: session!.userId,
      wallet: session!.wallet,
    }),
);
