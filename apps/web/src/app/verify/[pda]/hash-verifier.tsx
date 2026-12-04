"use client";

import {
  CircleCheck,
  CircleX,
  FileDown,
  FileUp,
  LoaderCircle,
} from "lucide-react";
import { useRef, useState } from "react";
import { HashChip } from "@/components/brand/hash-chip";
import { cn } from "@/lib/utils";
import { sha256 } from "@consorcios/shared/hashing";

type Phase = "idle" | "hashing" | "ok" | "fail" | "error";

/**
 * Verificador del contrato: el usuario suelta el archivo, se calcula SHA-256
 * en el navegador (crypto.subtle) y se compara con el hash on-chain.
 */
export function HashVerifier({
  expectedHash,
  exampleFile,
}: {
  expectedHash: string;
  exampleFile?: { href: string; name: string; sizeBytes: number };
}) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ hash: string; name: string } | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const verify = async (file: File) => {
    setPhase("hashing");
    setResult(null);
    try {
      const hash = await sha256(new Uint8Array(await file.arrayBuffer()));
      setResult({ hash, name: file.name });
      setPhase(
        hash.toLowerCase() === expectedHash.toLowerCase() ? "ok" : "fail",
      );
    } catch {
      setPhase("error");
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void verify(file);
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        role="button"
        tabIndex={0}
        aria-label="Soltar el archivo del contrato para verificar su hash"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xs border border-dashed px-4 py-7 text-center transition-colors print:hidden",
          drag
            ? "border-action bg-action/10"
            : "border-border bg-background/40 hover:border-muted-foreground/50 hover:bg-background/70",
        )}
      >
        {phase === "hashing" ? (
          <LoaderCircle
            className="size-5 text-gold motion-safe:animate-spin"
            aria-hidden
          />
        ) : (
          <FileUp className="size-5 text-muted-foreground" aria-hidden />
        )}
        <p className="text-sm">
          {phase === "hashing"
            ? "Calculando SHA-256…"
            : "Soltá el PDF del contrato acá"}
        </p>
        <p className="text-xs text-muted-foreground">
          o hacé clic para elegirlo — el archivo no sale de tu navegador
        </p>
        <input
          ref={inputRef}
          type="file"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void verify(file);
          }}
        />
      </div>

      {phase === "ok" && result && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-lg bg-ok/15 px-3 py-2.5 text-sm text-ok motion-safe:animate-[fadein_250ms_ease-out]"
        >
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong className="font-medium">
              Coincide: {result.name}
            </strong>{" "}
            es el contrato registrado on-chain.{" "}
            <span className="mt-1 inline-block">
              <HashChip value={result.hash} />
            </span>
          </span>
        </p>
      )}
      {phase === "fail" && result && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg bg-bad/15 px-3 py-2.5 text-sm text-bad motion-safe:animate-[fadein_250ms_ease-out]"
        >
          <CircleX className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            <strong className="font-medium">No coincide:</strong> {result.name}{" "}
            no es el contrato registrado.{" "}
            <span className="mt-1 flex flex-wrap items-center gap-1.5">
              <HashChip value={result.hash} label="Archivo" />
              <HashChip value={expectedHash} label="On-chain" />
            </span>
          </span>
        </div>
      )}
      {phase === "error" && (
        <p role="alert" className="text-sm text-bad">
          No se pudo leer el archivo. Probá de nuevo o elegilo con el botón.
        </p>
      )}

      {exampleFile && (
        <a
          href={exampleFile.href}
          download={exampleFile.name}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-2.5 text-sm font-medium transition-colors hover:bg-track print:hidden"
        >
          <FileDown className="size-4" aria-hidden />
          Descargar contrato de ejemplo (
          {Math.round(exampleFile.sizeBytes / 1024)} KB)
        </a>
      )}
    </div>
  );
}
