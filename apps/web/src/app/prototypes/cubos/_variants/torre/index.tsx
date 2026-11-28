"use client";

/**
 * PLACEHOLDER de la variante "Torre". El agente de la variante reemplaza este archivo entero.
 * Contrato: default export = componente sin props que renderiza la landing completa.
 */
export default function TorreVariant() {
  return (
    <section
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeItems: "center",
        alignContent: "center",
        gap: 12,
        padding: 24,
        textAlign: "center",
        background: "var(--cubos-bg)",
        color: "var(--cubos-text)",
      }}
    >
      <p style={{ margin: 0, fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--cubos-accent)" }}>
        Variante en construcción
      </p>
      <h1 style={{ margin: 0, fontSize: "clamp(40px, 8vw, 88px)", fontWeight: 600, letterSpacing: "-0.03em" }}>Torre</h1>
      <p style={{ margin: 0, maxWidth: 420, color: "var(--cubos-text-muted)" }}>Las PyMEs caen y se apilan como bloques del consorcio.</p>
    </section>
  );
}
