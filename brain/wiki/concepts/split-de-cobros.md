---
tags: [defi-escrow, fiscal-arca, solana]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Split De Cobros

Módulo 4. Una vez adjudicada la obra, cada pago en USDC que entra al vault se reparte atómicamente en menos de 1 s según los bps pactados (ejemplo 45/35/20) con `distribute_payment` ([[Consortium Builder]]). Elimina la retención del representante de la [[Union Transitoria]]. Es el cierre del [[Guion De Demo]] (USD 50,000 repartidos en vivo) y la base de la comisión sobre cobros del [[Modelo De Negocio]].

## Vacíos (de [[Debate De Vacios]])
- **La minera no paga en USDC** (consenso, alta): paga por transferencia bancaria en pesos o dólares, contra factura y con retenciones.
- **Impuestos** (consenso, alta): repartir el bruto ignora el CUIT de la UTE, las retenciones y los gastos comunes.
- Que el representante convierta los pagos rompe la tesis del producto. La única versión coherente es un barrido automático e irrevocable CBU/CVU → USDC → vault vía un PSAV regulado. Hoy es una **hipótesis que requiere un partner**.
- El porcentaje fijo no refleja certificados que corresponden a un solo socio.
- Falta conciliar pagos parciales (`reference_hash` + evento).
- Impuesto al cheque de alrededor de 1,2% por cada paso bancario, comparable con la comisión.
- Certificados en pesos frente a vault en USDC: riesgo cambiario.

## Decisión del debate
Se mantiene en la demo como **liquidación simulada** (wallet "Minera Devnet"), con monto neto y referencia al certificado, sin "bolsillo fiscal" on-chain. Producción: partner PSAV más liquidación neta (ver [[Vacios Priorizados]]).
