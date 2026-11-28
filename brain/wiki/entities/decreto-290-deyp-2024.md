---
tags: [legal-argentina, ute-consorcios]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Decreto 290 DEyP 2024

Decreto Acuerdo N° 290-DEyP/2024 de Jujuy. Reglamenta el Registro Provincial de Proveedores Locales de Productores Mineros.

- Exige ≥70% de contratación local (compre local y mano de obra jujeña).
- Toda [[Union Transitoria]] tiene que tener al menos un 30% de participación de proveedores locales inscriptos.
- En el MVP se valida on-chain como `local_share_bps >= 3000` en `create_consortium` ([[Consortium Builder]]), usando el flag `is_local_jujuy` del [[Pasaporte PyME KYB]].

## Crítica (de [[Debate De Vacios]])
- La validación on-chain es **consistente pero tautológica**: solo vale lo que valga quien marcó el flag, y no audita el Registro Provincial real.
- Hay que presentarla como auditabilidad, no como "cumplimiento del decreto". El paso siguiente sería que la attestation la emita una autoridad o cámara.
- La cita y el contenido exacto del decreto no fueron verificados contra el Boletín Oficial.
