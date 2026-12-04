# Blockchain — Armado de los contratos

Responsable: **Mayko**. Programa Anchor `consortium_builder` en `contracts/programs/consortium_builder`, cliente generado en `packages/solana-client`.

## 1. Toolchain
- Anchor CLI **1.2.x** (ya está instalado el 1.2.0), Solana CLI **4.1.x**, Rust estable, `anchor-lang`/`anchor-spl` 1.2 con el feature por defecto `solana-v3`.
- Falta instalar las platform-tools: `cargo build-sbf --tools-version v1.58 --install-only` (el `anchor --version` lo pide).
- Usar `NO_DNA=1 anchor build` / `anchor test` para que la salida no sea interactiva.
- Token: el USDC de prueba es un mint SPL Token clásico con 6 decimales. Se usan `InterfaceAccount<Mint/TokenAccount>` + `transfer_checked` para soportar también Token-2022.

## 2. Cuentas (state)

Todas con `#[derive(InitSpace)]` y el bump guardado.

### `Config` — PDA `["config"]`
```rust
pub struct Config {
    pub admin: Pubkey,        // puede actualizar config (Devnet: keypair de Mayko; prod: Squads)
    pub attester: Pubkey,     // único emisor válido de attestations (keypair del backend)
    pub usdc_mint: Pubkey,
    pub treasury: Pubkey,     // token account (USDC) que recibe el fee
    pub fee_bps: u16,         // ≤ 100 (1%)
    pub bump: u8,
}
```

### `CompanyAttestation` — PDA `["attestation", company_authority]`
```rust
pub struct CompanyAttestation {
    pub authority: Pubkey,        // wallet de la empresa (NO CUIT)
    pub issuer: Pubkey,           // == config.attester al emitir
    pub root_hash: [u8; 32],      // hash de los documentos vigentes (ver backend/seguridad §5)
    pub cuit_commitment: [u8; 32],
    pub is_local: bool,           // Decreto 290/24
    pub issued_at: i64,
    pub expires_at: i64,
    pub revoked: bool,
    pub bump: u8,
}
```

### `Consortium` — PDA `["consortium", creator, id.to_le_bytes()]`
```rust
pub const MAX_MEMBERS: usize = 8;
pub struct Consortium {
    pub creator: Pubkey,
    pub id: u64,
    pub representative: Pubkey,   // Art. 1465; debe ser miembro
    pub status: ConsortiumStatus, // Open | Sealed | Awarded | Lost | Refunded | Closed
    pub mint: Pubkey,
    pub contract_hash: [u8; 32],
    pub tender_ref_hash: [u8; 32],
    pub deadline_ts: i64,
    pub fund_total: u64,
    pub local_share_bps: u16,
    pub total_distributed: u64,
    pub payments_count: u32,
    pub created_at: i64,
    #[max_len(8)]
    pub members: Vec<Member>,
    pub bump: u8,
    pub vault_bump: u8,
}
pub struct Member {
    pub authority: Pubkey,
    pub share_bps: u16,
    pub fund_amount: u64,
    pub deposited: u64,
    pub signed: bool,
}
```

### Fund vault — token account PDA `["fund_vault", consortium]`
`token::mint = config.usdc_mint`, `token::authority = consortium`. Custodia **solo el Fondo Común**; los cobros no pasan por acá, así no se mezclan.

### Reserve vault (P1, cascada) — token account PDA `["reserve_vault", consortium]`
`token::mint = config.usdc_mint`, `token::authority = consortium`. Recibe la **reserva para gastos comunes** que se descuenta de cada cobro (ver la cascada en `distribute_payment`). Está separado del fund vault, así los aportes de los socios y los cobros no se mezclan. Campos nuevos en `Consortium`:
```rust
pub reserve_bps: u16,             // 0 a 3000 (máximo 30% del neto)
#[max_len(4)]
pub expense_payees: Vec<Pubkey>,  // destinatarios permitidos para pay_expense, fijados al crear
pub reserve_bump: u8,
```
**Con `reserve_bps = 0` el comportamiento es idéntico al P0**, así que la cascada no bloquea nada. Cuando se implemente, `create_consortium` recibe `reserve_bps` y `expense_payees` e **inicializa siempre** el reserve vault (aunque `reserve_bps = 0`), así no hay inicializaciones condicionales.

**Por qué una lista de destinatarios:** el producto existe para que el representante no maneje la plata solo. Con la lista, los destinatarios (subcontratista, cuenta de impuestos, etc.) se fijan al crear el consorcio, todos los socios los aceptan al hacer `sign_and_fund` y el representante solo puede pagar a esas wallets. P2: aprobación M-de-N por gasto.

### `PaymentReceipt` — PDA `["payment", consortium, reference_hash]`
```rust
pub struct PaymentReceipt {
    pub consortium: Pubkey,
    pub reference_hash: [u8; 32],
    pub payer: Pubkey,
    pub amount: u64,       // total pagado
    pub fee: u64,
    pub reserve: u64,      // (P1, cascada) lo que fue al reserve vault; 0 en el P0
    pub paid_at: i64,
    pub bump: u8,
}
```
Su existencia impide pagar dos veces el mismo certificado (falla el `init`) y sirve como recibo para la conciliación.

## 3. Máquina de estados
```
            create_consortium
                  │
                  ▼
   ┌──────────── Open ─────────────┐
   │ sign_and_fund (último) │ now > deadline: refund_if_expired
   ▼                        ▼
 Sealed                  Refunded (fin)
   │ set_outcome(awarded)      │ set_outcome(lost)
   ▼                           ▼
 Awarded ── distribute_payment*   Lost ── release_fund ──► Closed
   │ release_fund (representative)
   ▼
 Closed
```
`withdraw_before_seal` deja `Open` (el socio sale y vuelve a `signed=false`).

## 4. Instrucciones

| # | Instrucción | Firmante | Prioridad |
|---|---|---|---|
| 1 | `initialize_config(attester, usdc_mint, treasury, fee_bps)` | admin (payer) | P0 |
| 2 | `update_config(...)` | `config.admin` | P1 |
| 3 | `attest_company(root_hash, cuit_commitment, is_local, expires_at)` | `config.attester` | P0 |
| 4 | `refresh_attestation(root_hash, is_local, expires_at)` | `config.attester` | P0 |
| 5 | `revoke_attestation()` | `config.attester` | P0 |
| 6 | `create_consortium(args)` | creator (miembro) | P0 |
| 7 | `sign_and_fund()` | miembro | P0 |
| 8 | `withdraw_before_seal()` | miembro que depositó | P1 |
| 9 | `refund_if_expired()` | **cualquiera** | P0 |
| 10 | `set_outcome(awarded: bool)` | `representative` | P0 |
| 11 | `release_fund()` | cualquiera si `Lost`; `representative` si `Awarded` | P0 |
| 12 | `distribute_payment(amount, reference_hash)` | payer (wallet minera demo) | P0 (cascada: P1) |
| 13 | `pay_expense(amount, expense_ref_hash)` | `representative` | P1 (después de la cascada) |

### Validaciones clave

**`attest_company`**: `attester == config.attester`, `expires_at > now`. Hace `init` de la PDA (el payer es el attester). Emite `CompanyAttested`.

**`create_consortium(id, members: Vec<MemberInput>, representative_index: u8, contract_hash, tender_ref_hash, deadline_ts)`** (P1, cascada: `+ reserve_bps: u16, expense_payees: Vec<Pubkey>`)
- `2 ≤ members.len() ≤ MAX_MEMBERS`, sin authorities duplicadas, `Σ share_bps == 10_000`, cada `share_bps > 0` y `fund_amount > 0`.
- `creator` ∈ members; `representative_index < len`.
- `deadline_ts > now` y `deadline_ts ≤ now + 30 días`.
- `remaining_accounts[i]` = attestation del miembro `i`, en el mismo orden. Para cada una:
  - key == PDA `["attestation", members[i].authority]` y owner == este programa
  - se deserializa con chequeo de discriminator
  - `issuer == config.attester`, `!revoked`, `expires_at > deadline_ts`
- `local_share_bps = Σ share_bps de los miembros con is_local`; exige `≥ 3_000`.
- `contract_hash != [0;32]`.
- (P1, cascada) `reserve_bps ≤ 3_000` (`ReserveTooHigh`); `expense_payees.len() ≤ 4` y sin duplicados (`TooManyPayees` / `DuplicatePayee`); si `reserve_bps > 0`, al menos un destinatario (`MissingPayees`).
- Inicializa `Consortium` + fund vault y emite `ConsortiumCreated`.

**`sign_and_fund`**: `status == Open`, `now ≤ deadline_ts`, el firmante es miembro y `!signed`. Se pasa su attestation y se re-chequea que esté vigente y no revocada (así una revocación entre la creación y la firma bloquea). `transfer_checked(member_ata → fund_vault, fund_amount)`, después `signed = true`, `deposited = fund_amount`. Si firmaron todos → `Sealed` + `ConsortiumSealed`.

**`withdraw_before_seal`**: `Open`, miembro con `signed`. Transferencia `vault → member_ata` firmada por la PDA y luego `signed=false`, `deposited=0`.

**`refund_if_expired`**: `Open` y `now > deadline_ts`. `remaining_accounts` = ATA de cada miembro en orden (se valida `owner == member.authority` y `mint`). Devuelve cada `deposited > 0`, pasa a `Refunded` y emite `ConsortiumRefunded`.

**`set_outcome(awarded)`**: `Sealed`, el firmante es `representative`. Pasa a `Awarded` o `Lost`.

**`release_fund`**: devuelve a cada miembro su `deposited` y pasa a `Closed`. Si `Lost` lo puede ejecutar cualquiera; si `Awarded`, solo el `representative`. (P1, cascada) Si quedó saldo en el reserve vault, también se reparte por bps (el remanente al último) antes de cerrar.

**`distribute_payment(amount, reference_hash)`**
- `status == Awarded`, `amount > 0`, `reference_hash != 0`.
- `init` de `PaymentReceipt` (duplicado → error).
- `fee = amount * fee_bps / 10_000` → `treasury`.
- `net = amount - fee`; `share_i = net * bps_i / 10_000` para i < n-1; **el último miembro recibe el remanente** (`net - Σ`), así el total cuadra exacto.
- Transferencias directas `payer_ata → member_ata_i` (remaining accounts en orden, se valida owner y mint). No pasa por ningún vault.
- `total_distributed += distributable` (en el P0 `distributable = net`; con la cascada, `net - reserve`), `payments_count += 1`. `PaymentReceipt.reserve` guarda la reserva (0 en el P0). Emite `PaymentDistributed { consortium, reference_hash, amount, fee, shares: Vec<u64> }`.
- Aritmética con `checked_*` y `u128` para las multiplicaciones.

**Cascada (P1)**: el reparto deja de ser sobre el neto completo y pasa a tener tres escalones, en la misma tx:
1. `fee = amount * fee_bps / 10_000` → `treasury`.
2. `reserve = (amount - fee) * reserve_bps / 10_000` → `reserve_vault` (gastos comunes: subcontratistas, impuestos, sueldos).
3. `distributable = amount - fee - reserve` → socios por bps, con el remanente al último.

El evento `PaymentDistributed` suma `reserve: u64`. Ejemplo para la demo: 50.000 USDC, fee 50 bps y reserva 1.000 bps → 250 fee · 4.975 reserva · 44.775 repartidos 45/35/20.

**`pay_expense(amount, expense_ref_hash)`** (P1): `status == Awarded`, firma el `representative`, **`payee ∈ consortium.expense_payees`** (`PayeeNotAllowed`) y el ATA del payee se valida por owner y mint, `amount ≤ saldo del reserve vault`, `expense_ref_hash != 0`. Transfiere `reserve_vault → payee_ata` (el payee viene como cuenta y queda en el evento). Emite `ExpensePaid { consortium, payee, amount, expense_ref_hash, timestamp }`. Así cualquier socio puede auditar en qué se gastó la reserva.

## 5. Eventos
Se usa `emit_cpi!` (los eventos quedan en inner instructions y no se pierden si se truncan los logs; el checkeo los decodifica desde ahí):
`CompanyAttested`, `AttestationRefreshed`, `AttestationRevoked`, `ConsortiumCreated`, `MemberFunded`, `MemberWithdrew`, `ConsortiumSealed`, `ConsortiumRefunded`, `OutcomeSet`, `FundReleased`, `PaymentDistributed`, `ExpensePaid` (P1). Todos incluyen la pubkey del consorcio o la attestation y un `timestamp`.

## 6. Errores (`#[error_code]`)
`Unauthorized`, `InvalidAttester`, `AttestationRevoked`, `AttestationExpired`, `AttestationMismatch`, `TooManyMembers`, `TooFewMembers`, `DuplicateMember`, `InvalidShares`, `InsufficientLocalShare`, `CreatorNotMember`, `InvalidDeadline`, `InvalidStatus`, `DeadlinePassed`, `DeadlineNotReached`, `AlreadySigned`, `NotSigned`, `NotMember`, `InvalidTokenAccount`, `InvalidAmount`, `InvalidHash`, `FeeTooHigh`, `MathOverflow`, `ReserveTooHigh`, `InsufficientReserve`, `TooManyPayees`, `DuplicatePayee`, `MissingPayees`, `PayeeNotAllowed` (los últimos seis, P1).

## 7. Seguridad del programa
- Ninguna instrucción le permite al admin mover fondos de los vaults (no hay backdoor).
- Todos los token accounts se validan por mint y owner; el vault se valida por seeds.
- Remaining accounts: se valida la clave esperada, el owner y el discriminator; nunca se confía en el orden sin chequearlo.
- Rechazar cuentas mutables duplicadas (Anchor 1.x ya lo hace).
- Upgrade authority: la keypair de Mayko en Devnet, documentada. En el pitch: Squads multisig + timelock (P2).
- Sin datos sensibles on-chain: solo pubkeys, hashes y commitments.

## 8. Cliente (`packages/solana-client`)
- `anchor build` (en `contracts/`) → `contracts/target/idl/consortium_builder.json` → copiar a `idl/` → Codama (`@codama/nodes-from-anchor` + `@codama/renderers-js`) → `packages/solana-client/src/generated/`. Se commitea.
- Helpers a mano en `src/`: `findConfigPda`, `findAttestationPda(authority)`, `findConsortiumPda(creator, id)`, `findFundVaultPda(consortium)`, `findPaymentReceiptPda(consortium, refHash)`, `PROGRAM_ID`, `USDC_DECIMALS`, decoders de eventos y `consortiumStatusLabel`.
- Script `pnpm client:generate` en la raíz.

## 9. Criterios de aceptación
- [ ] `anchor build` sin warnings; IDL y cliente generados y commiteados.
- [ ] Las 12 instrucciones implementadas (P1: `update_config`, `withdraw_before_seal`).
- [ ] Todas las validaciones de §4 tienen un test que las ejercita ([pruebas](pruebas-devnet.md)).
- [ ] Deploy en Devnet con el program ID en `declare_id!`, `contracts/Anchor.toml` y las env de Vercel.
