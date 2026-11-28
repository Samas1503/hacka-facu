import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { contractData, contractFill } from "../../../test/fixtures/contract";
import { renderContract } from "../contract/contract-template";
import { extractPdfText } from "./pdf-text";
import { PdfService, parseMarkdown, sanitizeForWinAnsi } from "./pdf.service";

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

const SAMPLE = `# Título con acentos: áéíóú ñ ü

## Sección ¿pregunta? ¡exclamación!

Párrafo con **negrita** y una raya — y comillas “dobles”.

- Primer ítem
- Segundo ítem ≥ 30 %
1. Numerado

> Cita final
`;

describe("PdfService", () => {
  const pdf = new PdfService();

  it("es determinista: mismos bytes y mismo sha256", async () => {
    const a = await pdf.render(SAMPLE);
    await new Promise((r) => setTimeout(r, 15));
    const b = await pdf.render(SAMPLE);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
    expect(sha256(a)).toBe(sha256(b));
    expect(Buffer.from(a.subarray(0, 5)).toString()).toBe("%PDF-");
  });

  it("markdown distinto → hash distinto", async () => {
    const a = await pdf.render(SAMPLE);
    const b = await pdf.render(`${SAMPLE}\nOtro párrafo.`);
    expect(sha256(a)).not.toBe(sha256(b));
  });

  it("contrato completo: determinista y con salto de página", async () => {
    const md = renderContract(contractData(), contractFill());
    const a = await pdf.render(md);
    const b = await pdf.render(md);
    expect(sha256(a)).toBe(sha256(b));
    const text = await extractPdfText(a);
    expect(text).toContain("Página 2 de");
    expect(text).toContain("Ley 25.506");
  });

  it("no incluye fechas reales ni metadata variable", async () => {
    const raw = Buffer.from(await pdf.render(SAMPLE)).toString("latin1");
    expect(raw).toContain("D:20260101000000Z");
    expect(raw).not.toContain(`D:${new Date().getUTCFullYear() + 1}`);
    expect(raw).toContain("/ID [");
  });
});

describe("parseMarkdown", () => {
  it("reconoce títulos, párrafos, listas y citas", () => {
    expect(parseMarkdown(SAMPLE).map((b) => b.kind)).toEqual([
      "h1",
      "h2",
      "p",
      "li",
      "li",
      "li",
      "quote",
    ]);
  });
});

describe("sanitizeForWinAnsi", () => {
  const supported = new Set([..." abcdefghijklmnopqrstuvwxyzáéíóúñü¿¡—<=->?."].map((c) => c.codePointAt(0)!));
  it("conserva español y reemplaza lo no soportado", () => {
    expect(sanitizeForWinAnsi("áéíóú ñ ü ¿¡ —", supported)).toBe("áéíóú ñ ü ¿¡ —");
    expect(sanitizeForWinAnsi("a ≥ b → c", supported)).toBe("a >= b -> c");
    expect(sanitizeForWinAnsi("ā 中", supported)).toBe("a ?");
  });
});

describe("extractPdfText", () => {
  it("extrae el texto de un PDF generado por PdfService", async () => {
    const bytes = await new PdfService().render(SAMPLE);
    const text = await extractPdfText(bytes);
    expect(text).toContain("Título con acentos: áéíóú ñ ü");
    expect(text).toContain("¿pregunta? ¡exclamación!");
    expect(text).toContain("raya — y comillas");
    expect(text).toContain("Primer ítem");
    expect(text).toContain(">= 30 %");
    // No consume el buffer del caller.
    expect(bytes.byteLength).toBeGreaterThan(0);
  });

  it("lanza PdfTextError con bytes inválidos", async () => {
    await expect(extractPdfText(new TextEncoder().encode("no es un pdf"))).rejects.toThrow(
      /No se pudo extraer/,
    );
  });
});
