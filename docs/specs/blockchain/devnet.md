# Blockchain — Devnet desplegado

Estado real del deploy (2026-11-28). **La fuente de verdad es la cadena**; este documento solo la describe.

## Programa

| Qué | Valor |
|---|---|
| Program ID | `4sVjyH5prxD77mueyixQ2kq2puHZ5MW7edBR4n19E4dZ` |
| Deploy tx | [3n3PePnK…xUAwz](https://solscan.io/tx/3n3PePnKYifJCJY3HqaAqEQiZu8N3d3reXhG374gBQRMTwBybL4DjopkTHgyte5iceLxaMVxEfnmFGiS9jvxUAwz?cluster=devnet) |
| Upgrade authority | deployer local (`~/.config/solana/id.json`, fuera del repo) |
| Config PDA | [`8Eyhm9pL2RCthUVFuPS3TRgFZSwofN8LwCR1JSyzLWtj`](https://solscan.io/account/8Eyhm9pL2RCthUVFuPS3TRgFZSwofN8LwCR1JSyzLWtj?cluster=devnet) |
| Attester (config) | `2TowT99xSiUXcLGES4jAKGme7enPRcEqs5qd1zXnMmJ9` (keypair en `~/.config/solana/hacka-attester.json`, su secreto va a `ATTESTER_SECRET_KEY`) |
| USDC-test mint | `HMWqN6G6LeABBwdJvHEgvCKi3bBQNVncr6XAPFDjyozo` (6 decimales, SPL clásico) |
| Mint authority | keypair en `~/.config/solana/hacka-usdc-mint-authority.json` → `USDC_MINT_AUTHORITY_SECRET` |
| fee_bps | 50 (0,5 %) |
| Treasury ATA | `3LeMYG91UZfSoqVJo9F1vCZ2ezKWvj1tdEKRNfxCtAB4` (owner: deployer) |

Nota: el program ID fijo original de la spec (`E3eDn…`) no tenía keypair en ningún lado; se deployó con la keypair generada y se sincronizó todo (`anchor keys sync` + cliente Codama regenerado).

## Build reproducible

El default de platform-tools compila a SBPFv3, que Devnet **no tiene habilitado** (feature `BUwGL…V3cC` inactiva). Con v3 el deploy falla con `ELF error: sbpf_version … not enabled` y LiteSVM no carga el binario. Compilar así:

```bash
anchor keys sync   # solo si cambia la keypair del programa
cargo build-sbf --tools-version v1.54 --arch v1
solana program deploy contracts/target/deploy/consortium_builder.so \
  --program-id contracts/target/deploy/consortium_builder-keypair.json \
  --url devnet --keypair ~/.config/solana/id.json
```

## Wallets demo (burner, solo Devnet)

Generadas por `fund-wallets.ts`; secretos en `scripts/devnet/out/demo-wallets.json` (gitignored). El seed de la BD lee ese archivo, así las empresas demo usan estas mismas wallets.

| Rol | Pubkey |
|---|---|
| pyme1 | `6DHPw9vMMudypGMdrSEDgFFCdbMjPeieHU3TMAjwmgPw` |
| pyme2 | `4pCsj7UYGsbmUV9wtXKTJbkjpoRqHigSosrJU2HSP2VM` |
| pyme3 | `Cm2ZzQU5DihwoXjAYZry44P9Rgqs1HUrpaLLNUjHpZBR` |
| minera | `6TjjoU4rfL7R5ipJzzfFUfX8RefxBKdVqF2LxLjX9PFD` |

Cada una tiene ~1,5 SOL y 100.000 USDC-test. El rol attester de ese archivo se reemplazó por el attester real de la config (`2TowT…`) para que el E2E firme con la misma clave que el backend.

## E2E corrido (2026-11-28)

Flujo completo confirmado en Devnet con `e2e-demo.ts` — attestations ×3, create_consortium, sign_and_fund ×3 (Sealed), set_outcome(true), distribute_payment ×2 (split 45/35/20 con fee 50 bps) y release_fund. Consorcio de prueba: [`4DW4NTDZA5ndQBN75Uy6E4J94F8au5RYGjrAyNhME9xa`](https://solscan.io/account/4DW4NTDZA5ndQBN75Uy6E4J94F8au5RYGjrAyNhME9xa?cluster=devnet). Links por transacción en `scripts/devnet/out/last-run.json` (local, gitignored).

CUs medidos en esa corrida: create_consortium ~49,9k · sign_and_fund ~23–28k · distribute_payment ~43–45k · release_fund ~29,4k — lejos del límite, incluso con 3 miembros. La medición con 8 miembros quedó cubierta en LiteSVM (ver abajo).

## Validación LiteSVM con 8 miembros (2026-11-28)

`contracts/programs/consortium_builder/tests/cu_measurement.rs` construye un consorcio con el máximo de 8 miembros attestados, usando keypairs deterministas para que la medición sea reproducible. Todas las transacciones se ejecutaron sin `ComputeBudget` extra, o sea dentro del presupuesto default; el test además falla si una instrucción supera el 70 % del default (140.000 CU).

| Instrucción (8 miembros) | CU medida | % del default 200k | % del máximo 1,4M | Veredicto |
|---|---:|---:|---:|---|
| `create_consortium` | 64.096 | 32,0 % | 4,6 % | sin riesgo |
| `sign_and_fund` (máximo entre las 8 firmas) | 28.182 | 14,1 % | 2,0 % | sin riesgo |
| `sign_and_fund` (firma final que sella) | 27.713 | 13,9 % | 2,0 % | sin riesgo |
| `distribute_payment` (split a 8 socios) | 71.344 | 35,7 % | 5,1 % | sin riesgo |
| `refund_if_expired` (8 ATAs, fondeo parcial) | 31.258 | 15,6 % | 2,2 % | sin riesgo |

Nota: las CUs pueden variar algunos miles según el canonical bump de las PDAs involucradas; incluso tomando ese margen, el peor caso medido queda muy por debajo del umbral de riesgo de 70 % y del límite default de 200.000 CU.

`contracts/programs/consortium_builder/tests/refund_time_travel.rs` cubre el reembolso por expiración: crea un consorcio de 8 miembros, fondea solo los índices 0, 1, 4 y 6, warpea el sysvar `Clock` a `deadline_ts + 1`, ejecuta `refund_if_expired` y verifica que el vault queda en 0, el estado pasa a `Refunded`, `signed/deposited` se resetean y cada ATA vuelve exactamente a su balance inicial (los no fondeados quedan intactos).

Corrida completa verificada con `cargo test -p consortium_builder --tests -- --nocapture`: 50/50 tests pasan (48 originales + medición de CU + reembolso con time-travel).

## Pendientes de la spec §3.3

- [ ] Flujo desde la UI real con el backend en `CHAIN_ADAPTER=solana` + verificación de `tx/confirm`.
- [x] Reembolso con deadline corto (`refund_if_expired`): validación del programa resuelta en LiteSVM con time-travel y fondeo parcial de 8 miembros. No se ejecutó una transacción nueva de este caso en Devnet.
- [ ] Reconciliación BD ↔ cadena con 0 discrepancias.
- [x] Medición de CU con 8 miembros: `create_consortium` 64.096 CU, `sign_and_fund` máx. 28.182 CU, `distribute_payment` 71.344 CU; todas por debajo del 36 % del default, sin riesgo de límite.
- [x] Tests LiteSVM: el binario v1 carga y la corrida completa pasa 50/50.
- [ ] Video del E2E como plan B de la demo.
