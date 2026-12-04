# Blockchain — Pruebas y Devnet

Responsable: **Mayko**. Pirámide de tests: LiteSVM (unitarios, rápidos) → Surfpool (integración con time-travel) → Devnet (E2E real con el guion de demo).

## 1. Unitarios — LiteSVM (`tests/` o `contracts/programs/consortium_builder/tests/`)
Un archivo por grupo, con helpers `setup()` (programa cargado, mint USDC, config, 4 wallets con ATAs fondeadas) y `attest(wallet, is_local)`.

| Grupo | Casos |
|---|---|
| config | init ok · fee_bps > 100 falla · update solo admin |
| attestations | attest ok · attester distinto falla · `expires_at` pasado falla · refresh actualiza · revoke marca · re-init falla |
| create_consortium | ok con 3 socios (2 locales 70%) · Σbps ≠ 10000 · <30% local → `InsufficientLocalShare` · miembro duplicado · 9 miembros · creator no miembro · attestation revocada · vencida antes del deadline · attestation de otro emisor · remaining accounts en otro orden → `AttestationMismatch` · deadline pasado / > 30 días |
| sign_and_fund | ok parcial (Open) · el último sella (Sealed + evento) · doble firma falla · no miembro falla · después del deadline falla · attestation revocada entre la creación y la firma falla · saldo insuficiente |
| withdraw | ok vuelve a Open y se devuelve el depósito · sin firmar falla · después de Sealed falla |
| refund_if_expired | antes del deadline falla · después devuelve a todos los que depositaron (balances exactos) · ATA de otro owner falla · lo ejecuta un tercero sin relación (permissionless) |
| outcome / release | solo el representative · Lost → release por cualquiera · Awarded → release solo el representative · estados inválidos |
| distribute_payment | split 45/35/20 de 50.000 USDC con fee 50 bps (montos exactos y remanente al último) · mismo `reference_hash` dos veces falla · estado ≠ Awarded falla · ATA con mint incorrecto falla · `amount = 0` falla · monto impar (remanente) cuadra |
| cascada (P1) | 50.000 USDC con fee 50 bps + reserva 1.000 bps → 250 / 4.975 / 44.775 exactos · `reserve_bps = 0` se comporta igual que P0 · `reserve_bps > 3000` → `ReserveTooHigh` · `pay_expense` solo el representative · payee fuera de `expense_payees` → `PayeeNotAllowed` · `reserve_bps > 0` sin destinatarios → `MissingPayees` · `pay_expense` mayor al saldo → `InsufficientReserve` · `release_fund` reparte el saldo de la reserva por bps |

Avanzar el tiempo con `svm.set_sysvar::<Clock>()` para probar el deadline.

## 2. Integración — Surfpool
- `NO_DNA=1 anchor test` (Surfpool es el runner por defecto de Anchor 1.x), o en TS con `createClient().use(surfpool())` de `@solana/surfpool/kit`.
- Flujo completo en TS **usando el cliente Codama** (valida también que el cliente generado funcione): config → 3 attestations → create → 3× sign_and_fund → set_outcome(true) → distribute_payment ×2 → release_fund.
- Flujo de reembolso con time-travel (cheatcode `surfnet_timeTravel`) → `refund_if_expired`.
- Medir los CU de `create_consortium` (8 miembros) y `distribute_payment` (8 miembros). Si se acercan al límite, documentarlo y bajar `MAX_MEMBERS`.

## 3. Devnet

### 3.1 Deploy
```bash
solana config set --url devnet
solana-keygen new -o ~/.config/solana/hacka-deployer.json   # upgrade authority (NO commitear)
solana airdrop 5   # o el faucet web de Solana si hay rate limit
NO_DNA=1 anchor build && NO_DNA=1 anchor deploy --provider.cluster devnet
```
- Program ID fijo: `anchor keys sync` antes del primer deploy. Se publica en `docs/specs/blockchain/devnet.md` (lo crea Mayko) y en las env de Vercel.
- La keypair del programa y la upgrade authority quedan fuera del repo (`.gitignore`: `*.json` de keypairs, `contracts/target/deploy/*-keypair.json`).

### 3.2 Scripts (`scripts/devnet/`, TypeScript + Kit + cliente Codama)
| Script | Hace |
|---|---|
| `create-usdc-mint.ts` | crea el mint "USDC-test" de 6 decimales; mint authority = keypair del faucet (su secreto va a `USDC_MINT_AUTHORITY_SECRET`) |
| `init-config.ts` | `initialize_config` con `attester` = pubkey del backend, treasury ATA y `fee_bps = 50` |
| `fund-wallets.ts` | genera (si no existen) las 5 burner wallets demo en `demo-wallets.json` (gitignored) y les carga SOL + USDC-test |
| `e2e-demo.ts` | reproduce el guion completo y deja links a Solscan (`?cluster=devnet`) en `scripts/devnet/out/last-run.json` |
| `inspect.ts <pda>` | imprime cualquier cuenta del programa decodificada |

Todos los scripts leen keypairs de rutas pasadas por env y **nunca** imprimen secretos. Antes de enviar, simulan la tx y muestran un resumen (cluster, firmantes, montos).

### 3.3 Checklist E2E en Devnet (antes de la demo)
- [ ] El programa está desplegado y `inspect.ts` lee `Config`.
- [ ] El backend firma `attest_company` con la keypair attester y `tx/confirm` la verifica.
- [ ] Desde la UI: 3 PyMEs firman y fondean → `Sealed` → el QR muestra el estado on-chain.
- [ ] La wallet minera paga 50.000 USDC-test → split exacto visible en las 3 wallets.
- [ ] Reembolso: se crea un consorcio con deadline corto y `refund_if_expired` devuelve todo.
- [ ] La reconciliación da 0 discrepancias ([checkeo](checkeo-datos.md)).
- [ ] Plan B: si el RPC público de Devnet falla, cambiar a `SOLANA_RPC_URL_FALLBACK` (Helius, Triton, etc.) y tener un video del E2E grabado.

## 4. CI (P1)
GitHub Action: `anchor build` + tests LiteSVM en cada PR que toque `contracts/programs/**` o `packages/solana-client/**`.
