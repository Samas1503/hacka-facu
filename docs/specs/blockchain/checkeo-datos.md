# Blockchain — Checkeo de datos con la BD (Neon)

Responsable: **Mayko**. Código en `packages/backend/src/chain/`, que usan los services de Samas. Objetivo: que **la BD de Neon y Solana nunca diverjan sin que lo detectemos**, y que la cadena sea la fuente de verdad para todo estado financiero.

Regla: **cadena → BD, nunca al revés**. Si difieren en un estado on-chain, se corrige la BD (o se reporta). Si difieren en un hash, es una alerta: o se manipuló algo off-chain o hay un bug.

## 1. Módulos

```
packages/backend/src/chain/
├─ rpc.ts                    # cliente Kit (solanaRpc) con fallback; commitment 'confirmed'
├─ TxBuilder.ts              # arma instrucciones/tx sin firmar para el backend
├─ ChainReader.ts            # lee y decodifica cuentas del programa
├─ ChainVerifier.ts          # verifica una signature contra lo que se esperaba
├─ ReconciliationService.ts  # compara BD ↔ cadena y genera el reporte
└─ checks/                   # un archivo por tipo de chequeo (company, consortium, payments, privacy)
```

## 2. `TxBuilder`
```ts
class TxBuilder {
  createConsortium(p: { creator: Address; id: bigint; members: MemberInput[]; representativeIndex: number;
    contractHash: Uint8Array; tenderRefHash: Uint8Array; deadlineTs: bigint }): Promise<UnsignedTx>
  signAndFund(p: { consortium: Address; member: Address }): Promise<UnsignedTx>
  withdraw(...), refundIfExpired(...), setOutcome(...), releaseFund(...)
  distributePayment(p: { consortium: Address; payer: Address; amount: bigint; referenceHash: Uint8Array }): Promise<UnsignedTx>
  payExpense(p: { consortium: Address; representative: Address; payee: Address; amount: bigint; expenseRefHash: Uint8Array }): Promise<UnsignedTx> // P1, cascada
  attest(p: { authority: Address; rootHash; cuitCommitment; isLocal; expiresAt }): Promise<Instruction[]> // la firma AttesterSigner
}
// UnsignedTx = { base64: string; version: 0 | 1; blockhash; lastValidBlockHeight }
```
Resuelve las PDAs y los ATAs y arma las remaining accounts en el orden de `consortium_members.position`.

## 3. `ChainVerifier`
```ts
type TxKind = 'ATTEST' | 'REFRESH_ATTEST' | 'REVOKE_ATTEST' | 'CREATE_CONSORTIUM' | 'SIGN_AND_FUND' | 'WITHDRAW'
            | 'REFUND_EXPIRED' | 'SET_OUTCOME' | 'RELEASE_FUND' | 'DISTRIBUTE_PAYMENT' | 'PAY_EXPENSE' /* P1 */;
type VerifiedEvent = { kind: TxKind; signature: string; slot: bigint; blockTime: number; accounts: Record<string, Address>; data: ... };

verify(signature: string, expected: { kind: TxKind; entity: { consortiumPda?: Address; attestationPda?: Address; signer?: Address } }): Promise<VerifiedEvent>
```
Pasos:
1. `getTransaction(sig, { commitment: 'confirmed', maxSupportedTransactionVersion: 1 })`. Si no existe, reintenta hasta unos 20 s y después devuelve `TX_NOT_CONFIRMED`.
2. `meta.err === null`.
3. Encuentra la instrucción del `PROGRAM_ID` y comprueba que el **discriminator** corresponda a `kind` (los decoders salen del cliente Codama).
4. Comprueba que las cuentas clave coincidan con `expected.entity` (PDA del consorcio o la attestation) y que el firmante sea el esperado (la wallet del usuario de la sesión, o el attester).
5. Decodifica el evento `emit_cpi!` desde las inner instructions y valida sus campos contra los args.
6. Lee la cuenta afectada después de la tx (`ChainReader`) para confirmar el estado final.
7. Si algo no coincide → `CHAIN_MISMATCH` con el detalle, y se guarda en `tx_log` con status `MISMATCH`.

Es idempotente: la misma signature da el mismo resultado (el caché está en `tx_log`).

## 4. `ChainReader`
`getConfig()`, `getAttestation(authority)`, `getConsortium(pda)`, `getVaultBalance(consortiumPda)`, `listPaymentReceipts(consortiumPda)` (vía `getProgramAccounts` con filtro memcmp del discriminator + consorcio), `getTokenBalance(ata)`.
Todas validan owner == `PROGRAM_ID`, discriminator y tamaño antes de decodificar, y tratan los datos on-chain como no confiables.

## 5. `ReconciliationService` — qué se compara

### 5.1 Empresa / attestation
| Chequeo | BD | Cadena | Severidad |
|---|---|---|---|
| existe la attestation si status = VERIFIED | `attestations` ACTIVE | cuenta en `["attestation", authority]` | alta |
| `root_hash` | `HashingService.rootHash(docs vigentes aprobados)` **recalculado** | `root_hash` | **crítica** (documentos cambiados después de atestar) |
| `cuit_commitment` | `sha256(pepper‖cuit)` | `cuit_commitment` | crítica |
| `is_local` | `companies.is_local_jujuy` | `is_local` | alta |
| vigencia | `attestations.expires_at` | `expires_at` | media; si venció → marcar `EXPIRED` en la BD |
| revocación | status `REVOKED` | `revoked` | alta |
| emisor | — | `issuer == config.attester` | crítica |

### 5.2 Consorcio
| Chequeo | BD | Cadena | Severidad |
|---|---|---|---|
| estado | `consortia.status` | `status` | si la cadena va adelante → **auto-fix** en la BD + log; si la BD va adelante → crítica |
| miembros | `consortium_members` (wallet, bps, aporte, orden) | `members[]` | crítica |
| `contract_hash` | `contract_drafts.sha256` congelado **y** `sha256(PDF descargado del Blob)` | `contract_hash` | crítica (PDF alterado) |
| `tender_ref_hash`, `deadline`, `representative`, `local_share_bps` | `consortia.*` | campos | alta |
| saldo del vault | Σ `deposited` de los miembros firmados no reembolsados | balance del token account `fund_vault` | crítica |
| depósitos por miembro | `consortium_members.deposited` | `members[i].deposited` | alta |
| (P1) `reserve_bps` y `expense_payees` | `consortia.reserve_bps`, `consortia.expense_payees` | campos | crítica |
| (P1) saldo de la reserva | Σ `payments.reserve_amount` − Σ `expenses.amount` (− lo repartido en `release_fund`) | balance del token account `reserve_vault` | crítica |

### 5.3 Cobros
| Chequeo | Detalle | Severidad |
|---|---|---|
| cada `payments` CONFIRMED tiene su `PaymentReceipt` | amount, fee, **reserve** (`reserve_amount`) y payer iguales | crítica |
| cada `PaymentReceipt` on-chain tiene su fila en la BD | si falta → **auto-backfill** desde el evento de la tx | media |
| Σ shares por pago == amount − fee − reserve | `payment_shares` (en el P0 `reserve = 0`) | alta |
| `total_distributed` y `payments_count` | Σ(amount − fee − reserve) y count de la BD | alta |
| (P1) cada `expenses` tiene su evento `ExpensePaid` y viceversa | payee ∈ `expense_payees`, monto y referencia; si falta en la BD → **auto-backfill** desde la tx | crítica |

### 5.4 Privacidad (P1)
Escanear los datos de las cuentas del programa buscando el CUIT (11 dígitos) o el `legal_name` de las empresas de la BD. Cualquier coincidencia es **crítica**.

## 6. Cuándo corre
| Disparador | Alcance |
|---|---|
| `POST /api/tx/confirm` | la entidad afectada (consorcio, empresa o pago), sincrónico después de verificar |
| `GET /api/consortia/:id` y `/api/verify/:pda` | si `last_reconciled_at` > 5 min → reconcilia ese consorcio (rápido, solo lecturas) |
| `GET /api/cron/reconcile` (Vercel Cron, diario en Hobby) | todo |
| `pnpm chain:reconcile [--consortium <id>]` | CLI para Mayko y para depurar |

## 7. Reporte
Se guarda en `reconciliation_runs.report`:
```json
{
  "scope": "consortium", "entityId": "…", "checked": 14, "mismatches": 1, "autoFixed": 0,
  "items": [
    { "check": "consortium.contract_hash", "severity": "critical", "db": "ab12…", "chain": "cd34…",
      "action": "none", "hint": "El PDF del contrato en Blob no coincide con el hash anclado" }
  ]
}
```
La página `/verify/[pda]` muestra "Verificado contra Solana ✓ (hace N min)" o el aviso de discrepancia. El panel del attester lista las últimas corridas con discrepancias.

## 8. Criterios de aceptación
- [ ] `ChainVerifier` rechaza: una tx fallida, una tx de otro programa, una instrucción distinta a la esperada, un firmante distinto y un PDA distinto (tests con transacciones de Surfpool).
- [ ] Reconciliación sobre los datos del E2E de Devnet: **0 discrepancias**.
- [ ] Prueba de manipulación: cambiar a mano el PDF del contrato en Blob o un documento → la reconciliación lo marca como crítico.
- [ ] Prueba de backfill: pagar desde un script sin pasar por la API → el cron crea el `payments` faltante.
- [ ] El estado on-chain más nuevo actualiza la BD automáticamente y queda en `audit_log`.
