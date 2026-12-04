import "server-only";
import { extractText } from "unpdf";

export class PdfTextError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "PdfTextError";
  }
}

/** Extrae el texto plano de un PDF (todas las páginas, unidas por "\n"). */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  try {
    // PDF.js toma ownership del buffer: pasamos una copia.
    const { text } = await extractText(new Uint8Array(bytes), { mergePages: true });
    return text.replace(/[ \t]+\n/g, "\n").trim();
  } catch (err) {
    throw new PdfTextError("No se pudo extraer el texto del PDF", { cause: err });
  }
}
