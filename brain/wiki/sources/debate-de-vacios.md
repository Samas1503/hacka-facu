---
tags: [pitch-demo, legal-argentina, fiscal-arca]
sources: [debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Debate De Vacios

**Source:** debate-vacios/ (r1 y r2 de cursor, antigravity y devin)
**Date ingested:** 2026-11-28
**Type:** análisis multi-agente (2 rondas)

## Summary

Debate entre tres agentes (Cursor, Antigravity y Devin) sobre la [[Propuesta Hackathon Consorcios Mineros Solana]], coordinado con Orca orchestration. Ronda 1: cada agente analizó los vacíos por su cuenta (25 + 25 + 21 ítems, en cinco dimensiones: técnica, legal, producto, MVP y seguridad). Ronda 2: cada uno criticó a los otros, tomó postura en 6 puntos en disputa, agregó vacíos nuevos y armó su Top 10. La síntesis con las decisiones está en [[Vacios Priorizados]].

## Key Claims

- Hay consenso en que el pago de la minera no llega en USDC y en que el split del monto bruto ignora retenciones (ver [[Split De Cobros]]).
- Hay consenso en que la attestation no tiene emisor ni revocación (ver [[Pasaporte PyME KYB]]).
- Hay consenso en que la firma con wallet no es firma digital (Ley 25.506) y en que el Art. 1466 exige inscribir la UTE.
- Hay consenso en que el escrow USDC no es una Garantía de Oferta ejecutable por la minera (ver [[Escrow Todo O Nada]]).
- Hay consenso en que se promete de más con la solidaridad (ver [[Responsabilidad Solidaria]]) y con la IA (ver [[Agente IA Armador De UTE]]).
- Cursor propuso que el representante convierta a USDC; Antigravity objetó que eso rompe la tesis del producto.
- Antigravity propuso un auto-sweep CVU→USDC→vault vía PSAV; Cursor y Devin lo consideran una hipótesis, no una solución.
- Antigravity objetó usar el CUIT en claro como seed de PDA (enumerable con el padrón público).
- Antigravity objetó un `distribute_payment` sin permisos porque mezclaría la caución con los cobros.
- Cursor objetó usar parte del Fondo Común como colateral de indemnidad; Devin lo aceptó.
- Antigravity afirma que las MiPyME computan el impuesto al cheque contra Ganancias. **No verificado**: depende de la categoría.

## Entities Mentioned

- [[Solana Attestation Service]] — propuesto para resolver la emisión y revocación del KYB
- [[Consortium Builder]] — objeto de varias críticas técnicas
- [[Decreto 290 DEyP 2024]] — validar el ≥30% on-chain es tautológico

## Concepts Covered

- [[Pasaporte PyME KYB]], [[Escrow Todo O Nada]], [[Split De Cobros]], [[Responsabilidad Solidaria]], [[Agente IA Armador De UTE]], [[Modelo De Negocio]], [[Guion De Demo]], [[Union Transitoria]]
