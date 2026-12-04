import { getContractService } from "../../../../../../container";
import { withApi } from "../../../../../../http/withApi";
import { ContractVersionParams } from "@consorcios/shared/api/contracts";

/** GET /api/consortia/:id/contract/:version/pdf */
export const GET = withApi(
  { auth: "user", params: ContractVersionParams },
  async ({ session, params }) => {
    const doc = await getContractService().download(
      params.id,
      params.version,
      session!,
    );
    return new Response(doc.bytes as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "content-type": doc.contentType,
        "content-length": String(doc.bytes.byteLength),
        "content-disposition": `attachment; filename="${doc.fileName}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  },
);
