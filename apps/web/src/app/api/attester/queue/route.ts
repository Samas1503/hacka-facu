import { getAttestationService } from "@/server/container";
import { withApi } from "@/server/http/withApi";

export const GET = withApi({ auth: "attester" }, async () =>
  getAttestationService().queue(),
);
