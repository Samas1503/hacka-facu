/** Marca: tres estratos que se unen (consorcio) sobre una base (la cadena). Geometría simple. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        <path d="M3 17 9 8l4 5 3-4 5 8z" fill="var(--chart-1)" />
        <path
          d="M3 17 9 8l4 5"
          fill="none"
          stroke="var(--foreground)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <rect
          x="3"
          y="19"
          width="18"
          height="2"
          rx="1"
          fill="var(--foreground)"
        />
      </svg>
      <span className="text-[15px] font-semibold tracking-tight">
        Consorcio
      </span>
    </span>
  );
}
