"use client";

import { Download, Lock, ScanLine } from "lucide-react";
import Link from "next/link";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { useRef, useSyncExternalStore } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { cn } from "@/lib/utils";

/**
 * Certificado del consorcio sellado: QR que la minera escanea para verificar
 * el estado on-chain (landing.md §3). Apunta a /verify/<pda>.
 */
export function SealedCertificate({
  name,
  pda,
  fresh,
}: {
  name: string;
  pda: string;
  /** true si el sellado acaba de ocurrir en esta sesión (momento destacado). */
  fresh: boolean;
}) {
  // El QR depende de location.origin cuando falta NEXT_PUBLIC_APP_URL: se
  // resuelve en el cliente para no romper la hidratación.
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => null,
  );
  const base = process.env.NEXT_PUBLIC_APP_URL ?? origin;
  const url = base ? `${base}/verify/${pda}` : null;

  const svgRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const download = (href: string, file: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = file;
    a.click();
  };

  const downloadPng = () => {
    canvasRef.current?.toBlob((blob) => {
      if (blob) download(URL.createObjectURL(blob), `certificado-${pda.slice(0, 8)}.png`);
    }, "image/png");
  };

  const downloadSvg = () => {
    const svg = svgRef.current?.querySelector("svg");
    if (!svg) return;
    const blob = new Blob([new XMLSerializer().serializeToString(svg)], {
      type: "image/svg+xml",
    });
    download(URL.createObjectURL(blob), `certificado-${pda.slice(0, 8)}.svg`);
  };

  return (
    <section
      className="glass reveal flex flex-col gap-6 rounded-2xl p-5 md:p-6"
      style={{ "--i": 3 } as React.CSSProperties}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full bg-ok/15 text-ok",
              fresh && "motion-safe:animate-[soft-ping_2.4s_ease-out_3]",
            )}
          >
            <Lock className="size-4" aria-hidden />
          </span>
          <div>
            <h2 className="text-[15px] font-medium text-foreground">
              Consorcio sellado
            </h2>
            <p className="text-sm text-muted-foreground">
              Certificado verificable para {name}
            </p>
          </div>
        </div>
        {fresh && (
          <span className="rounded-full bg-gold/12 px-2.5 py-1 text-xs font-medium text-gold motion-safe:animate-[pop_400ms_cubic-bezier(0.16,1,0.3,1)_both]">
            Recién sellado
          </span>
        )}
      </div>

      <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
        <div
          ref={svgRef}
          className="shrink-0 rounded-2xl bg-cream p-3 motion-safe:animate-[pop-svg_500ms_cubic-bezier(0.16,1,0.3,1)_both]"
        >
          {url ? (
            <QRCodeSVG
              value={url}
              size={148}
              level="M"
              marginSize={0}
              bgColor="transparent"
              fgColor="#15120e"
              title={`Certificado del consorcio ${name}`}
            />
          ) : (
            <div className="size-[148px]" aria-hidden />
          )}
          {/* Canvas oculto a alta resolución para la descarga PNG. */}
          {url && (
            <QRCodeCanvas
              ref={canvasRef}
              value={url}
              size={1024}
              level="M"
              marginSize={4}
              bgColor="#efe3cf"
              fgColor="#15120e"
              className="hidden"
            />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <p className="flex items-start gap-2 text-sm text-muted-foreground">
            <ScanLine className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden />
            La minera lo escanea y ve el estado on-chain, el cupo local y el
            hash del contrato, sin pedirte ningún papel.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <HashChip value={pda} label="PDA" />
            {url && (
              <Link
                href={`/verify/${pda}`}
                className="text-sm text-action underline-offset-4 hover:underline"
              >
                Abrir certificado
              </Link>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={downloadPng}
              disabled={!url}
              className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-2 text-sm font-medium transition-colors hover:bg-track disabled:opacity-50"
            >
              <Download className="size-3.5" aria-hidden />
              PNG
            </button>
            <button
              type="button"
              onClick={downloadSvg}
              disabled={!url}
              className="inline-flex items-center gap-1.5 rounded-lg bg-secondary px-3 py-2 text-sm font-medium transition-colors hover:bg-track disabled:opacity-50"
            >
              <Download className="size-3.5" aria-hidden />
              SVG
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
