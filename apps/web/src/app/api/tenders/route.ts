import { getTenderService } from "@hacka/backend/container";
import { AppError } from "@hacka/backend/errors";
import { withApi } from "@/http/withApi";
import {
  CreateTenderFromUrlRequest,
  ListTendersQuery,
  MAX_TENDER_PDF_BYTES,
} from "@hacka/shared/api/tenders";

// runtime nodejs por defecto; `cacheComponents` no admite `export const runtime`.

// Margen para los boundaries y campos del multipart.
const MAX_BODY_BYTES = MAX_TENDER_PDF_BYTES + 64 * 1024;

/** POST /api/tenders: JSON `{ url }` o multipart con `file` (PDF). Rate limit IA. */
export const POST = withApi(
  { auth: "user", rateLimit: { key: "ai", limit: 10, windowSec: 3600 } },
  async ({ req, session }) => {
    const actor = session!;
    const contentType = (req.headers.get("content-type") ?? "").toLowerCase();

    if (contentType.startsWith("multipart/form-data")) {
      const length = Number(req.headers.get("content-length") ?? "0");
      if (length > MAX_BODY_BYTES) {
        throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
          maxBytes: MAX_TENDER_PDF_BYTES,
        });
      }
      let form: FormData;
      try {
        form = await req.formData();
      } catch {
        throw new AppError("VALIDATION", "multipart/form-data inválido");
      }
      const file = form.get("file");
      if (!(file instanceof File)) {
        throw new AppError("VALIDATION", "Falta el archivo", 400, {
          issues: [{ path: ["file"], message: "Requerido" }],
        });
      }
      if (file.size > MAX_TENDER_PDF_BYTES) {
        throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
          maxBytes: MAX_TENDER_PDF_BYTES,
        });
      }
      return getTenderService().createFromPdf(
        { bytes: new Uint8Array(await file.arrayBuffer()), name: file.name },
        actor,
      );
    }

    if (contentType.startsWith("application/json")) {
      let raw: unknown;
      try {
        raw = await req.json();
      } catch {
        throw new AppError("VALIDATION", "JSON inválido", 400, {
          issues: [{ message: "Body must be valid JSON" }],
        });
      }
      const parsed = CreateTenderFromUrlRequest.safeParse(raw);
      if (!parsed.success) {
        throw new AppError("VALIDATION", "Validación fallida", 400, {
          issues: parsed.error.issues,
        });
      }
      return getTenderService().createFromUrl(parsed.data.url, actor);
    }

    throw new AppError(
      "VALIDATION",
      "Content-Type no soportado: usá application/json con { url } o multipart/form-data con file",
      415,
    );
  },
);

export const GET = withApi(
  { auth: "user", query: ListTendersQuery },
  async ({ query }) => getTenderService().list(query),
);
