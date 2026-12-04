import { getConsortiumService } from "../../../container";
import { withApi } from "../../../http/withApi";
import { VerifyPdaParams } from "@consorcios/shared/api/verify";

export const GET = withApi(
  { auth: "public", params: VerifyPdaParams },
  async ({ params }) => getConsortiumService().verifyPublic(params.pda),
);
