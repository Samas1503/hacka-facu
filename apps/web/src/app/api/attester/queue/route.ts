import { getAttestationService } from "@hacka/backend/container";
import { withApi } from "@/http/withApi";

export const GET = withApi({ auth: "attester" }, async () =>
  getAttestationService().queue(),
);
