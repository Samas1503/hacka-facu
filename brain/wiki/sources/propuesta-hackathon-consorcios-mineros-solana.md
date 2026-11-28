---
tags: [pitch-demo, ute-consorcios, solana]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, propuesta-hackathon-texto.txt]
created: 2026-11-28
updated: 2026-11-28
---

# Propuesta Hackathon Consorcios Mineros Solana

**Source:** PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf (texto extraído en propuesta-hackathon-texto.txt)
**Date ingested:** 2026-11-28
**Type:** dossier de producto y arquitectura

## Summary

Dossier del equipo para la [[Dev3pack Hackathon]]: una plataforma B2B en Solana para armar rápido y operar con trazabilidad [[Union Transitoria]] (UTEs) entre PyMEs proveedoras mineras del NOA. Tesis central, "la paradoja del papeleo": las PyMEs tapan la desconfianza agregando burocracia (anexos, pagarés, copias certificadas), pero más papel no genera más confianza y les hace perder la ventana de 15–30 días de la licitación. Propone reemplazarlo por "confianza programable".

Secciones del documento:
1. Diagnóstico: normativa ([[Decreto 290 DEyP 2024]], Arts. 1463–1469 CCyCN) y cuatro fricciones (círculo del papeleo, [[Responsabilidad Solidaria]], nadie quiere aportar primero al Fondo Común, retención de cobros del socio líder).
2. Competencia: SAP Ariba/Wherex, Minexus/SICEP, MineHub/Minespider, Squads; se presenta como un "blue ocean".
3. Solución en 4 módulos: [[Pasaporte PyME KYB]], [[Agente IA Armador De UTE]], [[Escrow Todo O Nada]], [[Split De Cobros]] más un Certificado QR para la minera.
4. [[Mapa De Alcance De Consorcios]] (5 figuras jurídicas).
5. FODA con 4 objeciones y sus defensas.
6. [[Modelo De Negocio]] (4 fuentes de ingreso en USDC).
7. MVP de 30 h ([[Consortium Builder]] + app Next.js) y [[Guion De Demo]] de 2 min.

## Key Claims

- 6 proyectos de litio operando, 15 avanzados y más de 40 iniciales en el NOA (sin fuente citada).
- El Dec. 290/24 exige ≥70% de compre local y ≥30% de proveedores locales en cada UTE.
- Los pliegos imponen solidaridad, lo que anula en la práctica la regla mancomunada del Art. 1467.
- El representante (Art. 1465) cobra el 100% y tarda 30–90 días en girar su parte a los socios.
- La Garantía de Oferta es del 1–5%; las licitaciones mueven entre USD 150k y 2M+ (sin fuente citada).
- Split atómico en menos de 1 s; "Solana lo hace en 1 segundo y por $0.001".
- Defensa legal: el Art. 1463 admite instrumento privado y el Art. 1446 la libertad de formas; el SHA-256 da fecha cierta.
- Defensa de privacidad: documentos cifrados en Supabase; on-chain solo hashes y flags.
- Sponsors: Solana, Supabase, Firecrawl, ElevenLabs. Tracks: Best App Overall ($5k), Best Agentic ($250), Best DeFi ($250).

## Entities Mentioned

- [[Dev3pack Hackathon]] — el evento
- [[Decreto 290 DEyP 2024]] — norma de Jujuy que exige integración local
- [[Consortium Builder]] — el programa Anchor del MVP

## Concepts Covered

- [[Union Transitoria]], [[Responsabilidad Solidaria]]
- [[Pasaporte PyME KYB]], [[Agente IA Armador De UTE]], [[Escrow Todo O Nada]], [[Split De Cobros]]
- [[Modelo De Negocio]], [[Mapa De Alcance De Consorcios]], [[Guion De Demo]]

Análisis crítico: ver [[Vacios Priorizados]] y [[Debate De Vacios]].
