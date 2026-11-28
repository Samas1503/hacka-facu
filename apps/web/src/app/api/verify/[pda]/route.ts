import { getConsortiumService } from "@/server/container";
import { withApi } from "@/server/http/withApi";
import { VerifyPdaParams } from "@/shared/api/verify";

export const GET = withApi(
  { auth: "public", params: VerifyPdaParams },
  async ({ params }) => getConsortiumService().verifyPublic(params.pda),
);
