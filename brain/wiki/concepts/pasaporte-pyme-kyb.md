---
tags: [kyb-attestations, solana]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Pasaporte PyME KYB

Módulo 1 de la [[Propuesta Hackathon Consorcios Mineros Solana]] ("Cero Empresas Fantasma"). Cada PyME carga una sola vez su carpeta legal: CUIT, libre deuda fiscal y laboral, póliza de ART, ISO, flota e inscripción en el [[Decreto 290 DEyP 2024]]. Los PDFs quedan cifrados en Supabase y en Solana se publica una attestation con hashes SHA-256 y fechas de vigencia (`attest_company` en [[Consortium Builder]]). La idea es que un socio pueda verificar al otro "en 1 clic" sin ver sus balances.

## Vacíos (de [[Debate De Vacios]])
- **Quién emite y cómo se revoca** (consenso, alta): sin un emisor confiable es autodeclaración. Opción: [[Solana Attestation Service]] con la plataforma como emisor en el MVP y una etiqueta "autodeclarado / verificado".
- "Verificar sin espiar" es contradictorio: se confía en el verificador, no en los documentos. Propuesta: tres niveles de acceso (pares ven flags; un auditor ve documentos; la minera los ve vía el QR).
- Un PDF adulterado entra igual: habría que validar contra fuentes oficiales (QR de AFIP/SRT), queda como roadmap.
- Hashes predecibles: usar salt. No poner el CUIT en claro on-chain.
- Alguien puede reclamar el CUIT de otra empresa antes que ella: hace falta un estado UNCLAIMED hasta validar al apoderado.
- Gestión de claves del cifrado en Supabase y Ley 25.326 (datos personales de empleados en ART/F.931).
- Conflicto de interés: la plataforma avala a las PyMEs y cobra la comisión por cada UTE cerrada.
