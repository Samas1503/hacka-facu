import "server-only";
import {
  PDFDocument,
  PDFFont,
  PDFName,
  PDFPage,
  PDFHexString,
  StandardFonts,
  rgb,
} from "pdf-lib";

// Render markdown → PDF sin Chromium. Determinista: el mismo markdown produce
// exactamente los mismos bytes (fechas, Producer/Creator e /ID fijos), así el
// contractHash = sha256(pdfBytes) es reproducible.

const FIXED_DATE = new Date("2026-01-01T00:00:00.000Z");
const PRODUCER = "hacka-facu PdfService";
const PAGE = { width: 595.28, height: 841.89 }; // A4 en puntos
const MARGIN = { x: 56, top: 64, bottom: 64 };
const BODY_SIZE = 10.5;
const LINE_GAP = 1.4;

type Block =
  | { kind: "h1" | "h2" | "h3"; text: string }
  | { kind: "p"; text: string }
  | { kind: "li"; text: string; bullet: string }
  | { kind: "quote"; text: string }
  | { kind: "hr" };

// Reemplazos para caracteres fuera de WinAnsi (Helvetica estándar).
const REPLACEMENTS: Record<string, string> = {
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2015": "—",
  "\u2032": "'",
  "\u2033": '"',
  "\u2264": "<=",
  "\u2265": ">=",
  "\u2260": "!=",
  "\u2192": "->",
  "\u2190": "<-",
  "\u2194": "<->",
  "\u2212": "-",
  "\u00a0": " ",
  "\u202f": " ",
  "\u2009": " ",
  "\u200b": "",
  "\u2713": "v",
  "\u2714": "v",
  "\u2717": "x",
  "\u00d7": "x",
  "\u2248": "~",
  "\u2026": "...",
};

export function parseMarkdown(markdown: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  for (const raw of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    let m: RegExpMatchArray | null;
    if (!line) {
      flush();
    } else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flush();
      const level = Math.min(m[1].length, 3) as 1 | 2 | 3;
      blocks.push({ kind: `h${level}`, text: m[2] });
    } else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flush();
      blocks.push({ kind: "hr" });
    } else if ((m = line.match(/^[-*+]\s+(.*)$/))) {
      flush();
      blocks.push({ kind: "li", text: m[1], bullet: "•" });
    } else if ((m = line.match(/^(\d+)[.)]\s+(.*)$/))) {
      flush();
      blocks.push({ kind: "li", text: m[2], bullet: `${m[1]}.` });
    } else if ((m = line.match(/^>\s?(.*)$/))) {
      flush();
      blocks.push({ kind: "quote", text: m[1] });
    } else {
      para.push(line);
    }
  }
  flush();
  return blocks;
}

/** Quita marcas inline de markdown (negrita, itálica, código, links). */
function stripInline(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, "$1 ($2)")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_]([^*_]+)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/`([^`]*)`/g, "$1");
}

export class PdfService {
  async render(markdown: string): Promise<Uint8Array> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.setTitle(firstHeading(markdown) ?? "Documento", { showInWindowTitleBar: false });
    doc.setProducer(PRODUCER);
    doc.setCreator(PRODUCER);
    doc.setCreationDate(FIXED_DATE);
    doc.setModificationDate(FIXED_DATE);
    doc.setLanguage("es-AR");

    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
    const supported = new Set(regular.getCharacterSet());
    const clean = (t: string) => sanitizeForWinAnsi(stripInline(t), supported);

    const maxWidth = PAGE.width - MARGIN.x * 2;
    let page: PDFPage = doc.addPage([PAGE.width, PAGE.height]);
    let y = PAGE.height - MARGIN.top;

    const ensure = (h: number) => {
      if (y - h < MARGIN.bottom) {
        page = doc.addPage([PAGE.width, PAGE.height]);
        y = PAGE.height - MARGIN.top;
      }
    };
    const write = (text: string, font: PDFFont, size: number, indent = 0, prefix?: string) => {
      const lineH = size * LINE_GAP;
      const lines = wrap(text, font, size, maxWidth - indent);
      lines.forEach((ln, i) => {
        ensure(lineH);
        y -= lineH;
        if (i === 0 && prefix) {
          page.drawText(prefix, { x: MARGIN.x + indent - 12, y, size, font, color: rgb(0, 0, 0) });
        }
        page.drawText(ln, { x: MARGIN.x + indent, y, size, font, color: rgb(0, 0, 0) });
      });
    };

    for (const block of parseMarkdown(markdown)) {
      switch (block.kind) {
        case "h1":
          ensure(40);
          y -= 6;
          write(clean(block.text), bold, 16);
          y -= 8;
          break;
        case "h2":
          ensure(36);
          y -= 8;
          write(clean(block.text), bold, 12.5);
          y -= 4;
          break;
        case "h3":
          ensure(30);
          y -= 6;
          write(clean(block.text), bold, 11);
          y -= 2;
          break;
        case "p":
          write(clean(block.text), regular, BODY_SIZE);
          y -= 6;
          break;
        case "li":
          write(clean(block.text), regular, BODY_SIZE, 16, clean(block.bullet));
          y -= 3;
          break;
        case "quote":
          write(clean(block.text), oblique, BODY_SIZE, 12);
          y -= 6;
          break;
        case "hr":
          ensure(12);
          y -= 6;
          page.drawLine({
            start: { x: MARGIN.x, y },
            end: { x: PAGE.width - MARGIN.x, y },
            thickness: 0.5,
            color: rgb(0.5, 0.5, 0.5),
          });
          y -= 6;
          break;
      }
    }

    const pages = doc.getPages();
    pages.forEach((p, i) => {
      const label = `Página ${i + 1} de ${pages.length}`;
      const w = regular.widthOfTextAtSize(label, 8);
      p.drawText(label, { x: PAGE.width - MARGIN.x - w, y: 32, size: 8, font: regular, color: rgb(0.4, 0.4, 0.4) });
    });

    // /ID fijo derivado del contenido (pdf-lib no lo agrega por defecto;
    // lo fijamos para que ningún post-proceso lo genere aleatorio).
    const id = PDFHexString.of(await sha256Hex(markdown));
    doc.context.trailerInfo.ID = doc.context.obj([id, id]);
    // Sin metadata XMP ni campos variables extra.
    doc.catalog.delete(PDFName.of("Metadata"));

    return doc.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
  }
}

function firstHeading(markdown: string): string | undefined {
  const m = markdown.match(/^#\s+(.+)$/m);
  return m?.[1].replace(/[*_`]/g, "").trim();
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Reemplaza caracteres que Helvetica/WinAnsi no puede codificar. */
export function sanitizeForWinAnsi(text: string, supported: Set<number>): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0x0a || cp === 0x09) {
      out += " ";
    } else if (supported.has(cp)) {
      out += ch;
    } else if (REPLACEMENTS[ch] !== undefined) {
      out += [...REPLACEMENTS[ch]].every((c) => supported.has(c.codePointAt(0)!))
        ? REPLACEMENTS[ch]
        : "?";
    } else {
      // Intentar quitar diacríticos (ej. ā → a); si no, "?".
      const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      out += base && [...base].every((c) => supported.has(c.codePointAt(0)!)) ? base : "?";
    }
  }
  return out;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  const fits = (t: string) => font.widthOfTextAtSize(t, size) <= maxWidth;
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (fits(candidate)) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    // Palabra más ancha que la línea: cortarla por caracteres.
    let rest = word;
    while (!fits(rest)) {
      let n = rest.length - 1;
      while (n > 1 && !fits(rest.slice(0, n))) n--;
      lines.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    current = rest;
  }
  if (current) lines.push(current);
  return lines;
}
