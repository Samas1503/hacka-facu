"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import "./picker.css";

export interface PickerProps {
  /** Nombres de las variantes, en orden. */
  names: readonly string[];
  /** Índice activo (0-based). */
  active: number;
  onSelect: (index: number) => void;
  /** Re-monta la variante actual sin cambiarla. */
  onReplay: () => void;
}

/**
 * Picker del harness, según .agents/skills/prototype/PICKER.md (markup y CSS verbatim).
 * Teclas: 1–N y ←/→ cambian de variante, R repite. Se ignoran con foco en campos o con modificadores.
 */
export function Picker({ names, active, onSelect, onReplay }: PickerProps) {
  const navRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Posición del highlight: medida, no calculada (los anchos dependen del texto).
  useLayoutEffect(() => {
    const move = () => {
      const el = itemRefs.current[active];
      const hl = highlightRef.current;
      if (!el || !hl) return;
      hl.style.width = `${el.offsetWidth}px`;
      hl.style.transform = `translateX(${el.offsetLeft}px)`;
    };
    move();
    window.addEventListener("resize", move);
    return () => window.removeEventListener("resize", move);
  }, [active, names]);

  // El slide se habilita recién después del primer paint, así la carga no anima.
  useEffect(() => {
    let b = 0;
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => navRef.current?.setAttribute("data-ready", ""));
    });
    return () => {
      cancelAnimationFrame(a);
      cancelAnimationFrame(b);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= names.length) onSelect(num - 1);
      else if (e.key === "ArrowRight") onSelect((active + 1) % names.length);
      else if (e.key === "ArrowLeft") onSelect((active - 1 + names.length) % names.length);
      else if (e.key === "r" || e.key === "R") onReplay();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active, names.length, onSelect, onReplay]);

  return (
    <nav ref={navRef} className="proto-picker" aria-label="Prototype variants">
      <span ref={highlightRef} className="proto-picker-highlight" aria-hidden="true" />
      {names.map((name, i) => (
        <button
          key={name}
          ref={(el) => {
            itemRefs.current[i] = el;
          }}
          type="button"
          className="proto-picker-item"
          data-active={i === active ? "" : undefined}
          aria-current={i === active ? "true" : undefined}
          onClick={() => onSelect(i)}
        >
          {name}
        </button>
      ))}
      <span className="proto-picker-divider" aria-hidden="true" />
      <button
        type="button"
        className="proto-picker-item proto-picker-replay"
        aria-label="Replay animation (R)"
        onClick={onReplay}
      >
        ↻
      </button>
    </nav>
  );
}
