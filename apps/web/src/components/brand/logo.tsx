/** Marca: el mismo cubo isométrico de la landing (cada cubo es una PyME del tablero). */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className ?? ""}`}>
      <svg viewBox="0 0 20 22" width="18" height="20" aria-hidden>
        <path d="M10 1 19 6 10 11 1 6Z" fill="#E9E5DC" />
        <path d="M1 6 10 11V21L1 16Z" fill="#A5A199" />
        <path d="M19 6 10 11V21L19 16Z" fill="#6B6862" />
      </svg>
      <span className="text-[15px] font-medium tracking-[-0.01em]">Consorcios PyME</span>
    </span>
  );
}
