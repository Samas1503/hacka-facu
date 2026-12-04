import { getAttestationService } from "../../../container";
import { withApi } from "../../../http/withApi";

export const GET = withApi({ auth: "attester" }, async () =>
  getAttestationService().queue(),
);
