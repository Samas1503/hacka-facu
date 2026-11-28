---
tags: [solana, anchor, defi-escrow]
sources: [PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf, debate-vacios/r1-cursor.md, debate-vacios/r1-antigravity.md, debate-vacios/r1-devin.md, debate-vacios/r2-cursor.md, debate-vacios/r2-antigravity.md, debate-vacios/r2-devin.md]
created: 2026-11-28
updated: 2026-11-28
---

# Consortium Builder

Programa Anchor del MVP en Solana Devnet descrito en la [[Propuesta Hackathon Consorcios Mineros Solana]].

## Instrucciones propuestas
1. `attest_company`: registra una PyME con el hash de su carpeta legal, la fecha de vencimiento y el flag `is_local_jujuy` ([[Pasaporte PyME KYB]]).
2. `create_consortium`: crea la UTE con `contract_pdf_hash`, las wallets de los socios, los % en bps y la caución requerida, y valida `local_share_bps >= 3000` ([[Decreto 290 DEyP 2024]]).
3. `sign_and_fund_vault`: cada socio firma y deposita su parte en USDC; con la última firma pasa a SEALED, y si vence el plazo se habilita `refund_if_expired` ([[Escrow Todo O Nada]]).
4. `distribute_payment`: reparte cada pago entrante según los bps ([[Split De Cobros]]).

## Vacíos técnicos (de [[Debate De Vacios]])
- No hay modelo de cuentas: faltan PDAs, seeds, vault ATA y `Config`.
- No se definen la upgrade authority ni el admin de comisiones (se propone Squads multisig con timelock).
- No hay salida después de SEALED (release/forfeit) ni máquina de estados completa (OPEN → SEALED → AWARDED/LOST → RELEASED).
- `refund_if_expired` tiene que poder ejecutarlo cualquiera, y conviene validar el `deadline` en `sign_and_fund_vault`.
- Falta un retiro o rechazo antes del sellado (`withdraw_before_seal`).
- No usar el CUIT en claro como seed: usar la pubkey de la empresa o un hash con salt.
- Hay que separar las cuentas de caución y de cobros; `distribute_payment` no puede repartir el saldo sin distinguir.
- Falta un `reference_hash` del certificado o factura, el monto neto y un evento para conciliar.
- Falta repartir el remanente de redondeo y fijar un `MAX_MEMBERS`.
- No hay `update_member_payout_wallet` para rotar wallets durante la obra.
- No está definido si sellar requiere unanimidad o mayoría.
- Las PyMEs no tienen SOL para pagar fees: hace falta un fee payer o relayer.
- Para la emisión del KYB se puede apoyar en [[Solana Attestation Service]] en vez de un sistema propio.
