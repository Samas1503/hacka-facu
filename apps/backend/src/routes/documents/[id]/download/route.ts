import { getDocumentService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { DocumentIdParams } from "@consorcios/shared/api/documents";

export const GET = withApi(
  { auth: "user", params: DocumentIdParams },
  async ({ session, params }) => {
    const doc = await getDocumentService().download(params.id, session!);
    return new Response(doc.bytes as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "content-type": doc.contentType,
        "content-length": String(doc.sizeBytes),
        "content-disposition": `attachment; filename="${doc.fileName}"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  },
);
