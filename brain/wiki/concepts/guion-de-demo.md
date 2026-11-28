---
tags: [pitch-demo]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Guion De Demo

Guion de 2:00 min de la [[Propuesta Hackathon Consorcios Mineros Solana]]:
- **0:00–0:25:** la trampa del papeleo.
- **0:25–1:00:** auditoría más IA: 3 PyMEs con attestations en verde ([[Pasaporte PyME KYB]]); el [[Agente IA Armador De UTE]] valida el ≥30%, redacta el contrato y calcula el hash.
- **1:00–1:35:** firma multiparte y depósito en el [[Escrow Todo O Nada]]; se sella y se escanea el QR.
- **1:35–2:00:** se paga un certificado de USD 50,000 con [[Split De Cobros]] en 1 s.

App: Next.js + Wallet Adapter + Supabase + IA, con directorio, sala, panel de firmas y página pública de verificación QR.

## Ajustes del debate ([[Vacios Priorizados]])
- Tabla de qué es real y qué simulado, más un selector de rol (PyME 1/2/3/Minera).
- Respaldo para Firecrawl (PDF local) y ElevenLabs (mp3 generado de antemano, unos 7 s).
- Etiquetar el split como "liquidación simulada".
- Contradicción: el FODA promete passkeys, pero el MVP usa Wallet Adapter. No prometerlo en vivo.
- SOL y USDC de Devnet precargados para que ninguna firma falle.
