---
tags: [defi-escrow, solana]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Escrow Todo O Nada

Módulo 3 (track DeFi). Cuando se firma, se registra el hash del acuerdo y se abre un vault multiparte en USDC para la Garantía de Oferta y el Fondo Común. Si al vencer el plazo falta una firma o un depósito, cada PyME recupera el 100%. Al sellarse se emite un Certificado QR auditable para el sobre de la licitación. Propone generar yield DeFi mientras dura la evaluación (60–90 días). Implementado con `sign_and_fund_vault` y `refund_if_expired` en [[Consortium Builder]].

## Vacíos (de [[Debate De Vacios]])
- **Garantía de Oferta ≠ Fondo Común** (consenso, alta): la minera exige una póliza de caución o un aval bancario a su favor. Un vault que devuelve la plata a las PyMEs no es una garantía ejecutable. Decisión: el escrow cubre el Fondo Común y la contragarantía o prima entre socios; el QR no reemplaza la póliza.
- No hay salida después de SEALED ni estados completos.
- El reembolso no es "automático": alguien tiene que ejecutarlo (sin permisos o con un crank).
- **Yield:** pone en riesgo el capital de una garantía, no está en el MVP y puede ser actividad regulada. Decisión: sacarlo del [[Modelo De Negocio]]; como mucho, simulado y etiquetado.
- El QR tiene que verificarse contra el RPC de Solana (no contra Supabase) y recalcular en el navegador el SHA-256 del PDF.
- Publicar socios y montos on-chain antes de la apertura de sobres filtra información competitiva (severidad media; mitigar con commitments).
- Riesgo de que Circle congele los USDC.
