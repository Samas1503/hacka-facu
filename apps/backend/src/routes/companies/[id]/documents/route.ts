import { getDocumentService } from "../../../../container";
import { AppError } from "../../../../errors";
import { withApi } from "../../../../http/withApi";
import { CompanyIdParams } from "@consorcios/shared/api/companies";
import {
  MAX_DOCUMENT_BYTES,
  UploadDocumentFields,
} from "@consorcios/shared/api/documents";

// Margen para los boundaries y campos del multipart.
const MAX_BODY_BYTES = MAX_DOCUMENT_BYTES + 64 * 1024;

export const POST = withApi(
  { auth: "user", params: CompanyIdParams },
  async ({ req, session, params }) => {
    const length = Number(req.headers.get("content-length") ?? "0");
    if (length > MAX_BODY_BYTES) {
      throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
        maxBytes: MAX_DOCUMENT_BYTES,
      });
    }

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new AppError("VALIDATION", "Se espera multipart/form-data");
    }

    const file = form.get("file");
    if (!(file instanceof File)) {
      throw new AppError("VALIDATION", "Falta el archivo", 400, {
        issues: [{ path: ["file"], message: "Requerido" }],
      });
    }

    const fields = UploadDocumentFields.safeParse({
      docType: form.get("docType") ?? undefined,
      issuedAt: form.get("issuedAt") ?? undefined,
      expiresAt: form.get("expiresAt") ?? undefined,
      consent: form.get("consent") ?? undefined,
    });
    if (!fields.success) {
      throw new AppError("VALIDATION", "Validación fallida", 400, {
        issues: fields.error.issues,
      });
    }

    if (file.size > MAX_DOCUMENT_BYTES) {
      throw new AppError("VALIDATION", "El archivo supera los 4 MB", 400, {
        maxBytes: MAX_DOCUMENT_BYTES,
      });
    }

    return getDocumentService().upload(
      params.id,
      {
        bytes: new Uint8Array(await file.arrayBuffer()),
        name: file.name,
        type: file.type,
      },
      {
        docType: fields.data.docType,
        issuedAt: fields.data.issuedAt,
        expiresAt: fields.data.expiresAt,
        consent: fields.data.consent === "true",
      },
      session!,
    );
  },
);

export const GET = withApi(
  { auth: "user", params: CompanyIdParams },
  async ({ session, params }) => ({
    items: await getDocumentService().list(params.id, session!),
  }),
);
