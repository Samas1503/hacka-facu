import { getAttestationService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { AttesterCompanyParams } from "@hacka/shared/api/attester";

export const POST = withApi(
  { auth: "attester", params: AttesterCompanyParams },
  async ({ session, params }) =>
    getAttestationService().approve(params.id, {
      userId: session!.userId,
      wallet: session!.wallet,
    }),
);
