---
tags: [pitch-demo, legal-argentina, fiscal-arca, defi-escrow]
sources: [debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Vacios Priorizados

Síntesis del [[Debate De Vacios]] sobre la [[Propuesta Hackathon Consorcios Mineros Solana]]: es la página de trabajo del equipo.

## Top 10 consensuado
1. **El pago de la minera no llega en USDC.** Ver [[Split De Cobros]].
2. **Impuestos de la UTE** (CUIT, retenciones, gastos comunes). Ver [[Union Transitoria]].
3. **Nadie dice quién avala el KYB** ni cómo se revoca. Ver [[Pasaporte PyME KYB]] y [[Solana Attestation Service]].
4. **Firma con wallet ≠ Ley 25.506**, y el Art. 1466 exige inscribir la UTE.
5. **Garantía de Oferta ≠ Fondo Común.** Ver [[Escrow Todo O Nada]].
6. **El vault no tiene salida después de SEALED** ni gobernanza (adendas, salida de un socio). Ver [[Consortium Builder]].
7. **Se promete de más en solidaridad e IA.** Ver [[Responsabilidad Solidaria]] y [[Agente IA Armador De UTE]].
8. **Falta la base técnica de Anchor** (PDAs, upgrade authority, reembolso sin permisos).
9. **Regulación** (PSAV/CNV, UIF, BCRA) y la contradicción entre passkeys y Wallet Adapter.
10. **Qué es real y qué simulado en el MVP**, más el yield que no está en el MVP. Ver [[Guion De Demo]].

## Disputas y decisión
| Tema | Decisión |
|---|---|
| Split en la demo | Se mantiene, como liquidación **simulada**, con monto neto y `reference_hash`; sin TaxVault on-chain |
| Cómo entra la plata | Auto-sweep CVU→USDC→vault vía PSAV = hipótesis que requiere partner; no "el representante convierte" |
| ≥30% on-chain | Se hace (es barato y auditable), pero no se vende como cumplimiento del [[Decreto 290 DEyP 2024]] |
| Yield | Fuera del [[Modelo De Negocio]]; como mucho, roadmap |
| Filtración competitiva | Severidad media; sin CUIT en claro en seeds y con hashes con salt |
| ElevenLabs | Audio de unos 7 s generado de antemano; no es prioridad |
| Colateral de indemnidad | Descartado; se retienen los cobros futuros del socio que incumple |
| `distribute_payment` sin permisos | Descartado; cuentas separadas para caución y cobros |

## Vacíos nuevos (ronda 2)
- Rol on-chain y mandato del representante (Art. 1465).
- Quién autoriza `distribute_payment` y qué certificado de obra lo respalda.
- Conflicto de interés entre avalar a las PyMEs y cobrar la comisión.
- Riesgo de que Circle congele los USDC.
- Unanimidad o mayoría para sellar.
- Conciliación de pagos parciales.
- CUIT reclamado por otra empresa.
- Rotación de wallets durante la obra.
- Certificados en pesos frente a escrow en USDC.
- Impuesto al cheque (el cómputo MiPyME **no está verificado**).
- Cifras sin fuente.

## Top 5 para la demo
1. Tabla de qué es real y qué simulado, más el selector de rol.
2. Quién emite la attestation, con vencimiento y revocación, y la etiqueta "autodeclarado / verificado".
3. Separar la Garantía (póliza) del Fondo Común (escrow) y completar los estados del vault.
4. Slide legal honesta: qué es vinculante y qué no.
5. Respuesta preparada a "¿la minera paga en USDC?".
