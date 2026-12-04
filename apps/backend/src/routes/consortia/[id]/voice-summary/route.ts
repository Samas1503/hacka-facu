import { getVoiceService } from "../../../../container";
import { withApi } from "../../../../http/withApi";
import { ConsortiumIdParams } from "@consorcios/shared/api/consortia";

/** POST /api/consortia/:id/voice-summary → `{ url, fallback }`. */
export const POST = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) =>
    getVoiceService().summary(params.id, session!),
);

/**
 * GET /api/consortia/:id/voice-summary — stream del mp3 en Blob privado
 * (no se expone la URL del store).
 */
export const GET = withApi(
  { auth: "user", params: ConsortiumIdParams },
  async ({ session, params }) => {
    const audio = await getVoiceService().stream(params.id, session!);
    return new Response(audio.bytes as Uint8Array<ArrayBuffer>, {
      status: 200,
      headers: {
        "content-type": audio.contentType,
        "content-length": String(audio.bytes.byteLength),
        "cache-control": "private, max-age=3600",
        "x-content-type-options": "nosniff",
      },
    });
  },
);
