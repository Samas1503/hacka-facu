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
solana program deploy target/deploy/consortium_builder.so \
  --program-id target/deploy/consortium_builder-keypair.json \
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

CUs medidos en esa corrida: create_consortium ~49,9k · sign_and_fund ~23–28k · distribute_payment ~43–45k · release_fund ~29,4k — lejos del límite, incluso con 3 miembros. Falta medir con 8 (TODO de la spec).

## Pendientes de la spec §3.3

- [ ] Flujo desde la UI real con el backend en `CHAIN_ADAPTER=solana` + verificación de `tx/confirm`.
- [ ] Reembolso con deadline corto (`refund_if_expired`) en Devnet.
- [ ] Reconciliación BD ↔ cadena con 0 discrepancias.
- [ ] Medición de CU con 8 miembros.
- [ ] Tests LiteSVM: el binario v1 carga, pero la corrida completa quedó pendiente de verificación.
- [ ] Video del E2E como plan B de la demo.
