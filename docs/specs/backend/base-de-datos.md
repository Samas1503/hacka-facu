# Backend — Base de datos (Neon)

Responsable: **Samas**. Postgres en **Neon** con Drizzle ORM. El paquete `packages/db` lo importan `apps/web` y el checkeo de Mayko.

## 1. Setup
- Neon desde el Vercel Marketplace, que inyecta `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED`.
- Runtime: `drizzle-orm/neon-http` con `@neondatabase/serverless` (HTTP, ideal para funciones serverless). Para transacciones multi-statement se usa el driver `neon-serverless` (WebSocket) con `Pool`.
- Migraciones: `drizzle-kit generate` → SQL en `packages/db/migrations/` (commiteado) → `pnpm db:migrate` con `DATABASE_URL_UNPOOLED`.
- Seed: `pnpm db:seed` carga los datos sintéticos de la demo: 4 empresas (3 jujeñas) para el P0, ampliable a **10–12** con capacidades variadas para el matcheo (P1), 1 minera demo, 1 attester y 1 pliego de ejemplo. Usa las pubkeys de las burner wallets de `scripts/devnet/demo-wallets.json` (ver [dashboard §1](../frontend/dashboard.md#1-infra-del-front)).
- Ramas Neon: `main` (producción) y `dev` (local). P1: rama por preview de Vercel.

## 2. Convenciones
- PK `id uuid default gen_random_uuid()`. Timestamps `created_at`/`updated_at timestamptz default now()`.
- Pubkeys en `varchar(44)`. Hashes en `char(64)` (hex). Montos USDC en `bigint` (unidades mínimas, 6 decimales) y bps en `smallint`.
- Enums de Postgres para los estados (se definen una sola vez en `packages/shared/src/domain.ts` y se reutilizan en Drizzle).
- Soft delete solo donde se indique.

## 3. Enums
```
user_role:          user | attester
company_status:     UNCLAIMED | PENDING_VERIFICATION | VERIFIED | REJECTED | REVOKED | EXPIRED
doc_type:           AFIP_LIBRE_DEUDA | ART | REG_290 | ISO | ESTATUTO | SEGURO | FLOTA | OTRO
doc_review:         PENDING | APPROVED | REJECTED
attestation_status: ACTIVE | REVOKED | EXPIRED | SUPERSEDED
consortium_status:  DRAFT | OPEN | SEALED | AWARDED | LOST | REFUNDED | CLOSED   (OPEN en adelante = espejo on-chain)
payment_status:     PREPARED | CONFIRMED | FAILED
tx_kind:            ATTEST | REFRESH_ATTEST | REVOKE_ATTEST | CREATE_CONSORTIUM | SIGN_AND_FUND | WITHDRAW | REFUND_EXPIRED | SET_OUTCOME | RELEASE_FUND | DISTRIBUTE_PAYMENT | PAY_EXPENSE (P1) | FAUCET
```

## 4. Tablas

### `users`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| wallet | varchar(44) unique not null | |
| role | user_role default 'user' | `attester` si la wallet está en `ATTESTER_ADMIN_WALLETS` |
| display_name | text | |
| is_demo_minera | boolean default false | |

### `auth_nonces`
`nonce text PK, wallet varchar(44), expires_at timestamptz, used_at timestamptz null`. Índice en `(wallet)`. Limpieza por cron.

### `companies`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| legal_name | text not null | **nunca on-chain** |
| cuit | varchar(11) unique not null | solo dígitos; se enmascara en las respuestas públicas |
| cuit_commitment | char(64) | `sha256(pepper‖cuit)` |
| rubro | text | metalúrgica, logística, vial, EPP... |
| is_local_jujuy | boolean default false | se declara, y el attester lo confirma con `REG_290` |
| capabilities | jsonb default '{}' | (P1, matcheo) `{ fleet: { trucks, machines }, certifications: [], experienceYears, services: [] }` |
| authority_wallet | varchar(44) | wallet que firma por la empresa (seed del PDA) |
| status | company_status default 'PENDING_VERIFICATION' | |
| consent_at | timestamptz | Ley 25.326 |
| created_by | uuid FK users | |

### `company_members`
`company_id FK, user_id FK, role ('owner'|'member')`, PK `(company_id, user_id)`.

### `company_documents`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| company_id | uuid FK | |
| doc_type | doc_type | |
| blob_path | text | ruta en el Blob privado |
| iv / auth_tag | text (base64) | AES-GCM |
| file_sha256 | char(64) | |
| salt | char(32) | hex de 16 B |
| salted_hash | char(64) | |
| size_bytes | int | |
| issued_at / expires_at | date | vigencia declarada; el attester la valida |
| review | doc_review default 'PENDING' | |
| reviewed_by / reviewed_at | uuid / timestamptz | |
| deleted_at | timestamptz null | soft delete |

### `attestations`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| company_id | uuid FK | |
| attestation_pda | varchar(44) | `["attestation", authority_wallet]` |
| root_hash | char(64) | debe coincidir con la cadena |
| is_local | boolean | |
| issued_at / expires_at | timestamptz | |
| issuer_wallet | varchar(44) | |
| status | attestation_status | |
| tx_signature | varchar(88) | |
| revoked_reason | text | |

Índice único parcial: una sola `ACTIVE` por empresa.

### `tenders`
`id, title, mining_company, source_url, pdf_blob_path, raw_text_blob_path, requirements jsonb (TenderRequirements), deadline timestamptz, required_local_bps smallint default 3000, ai_model, created_by`.

### `consortia`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| name | text | |
| tender_id | uuid FK | |
| onchain_id | bigint | `id` u64 del PDA (se asigna al preparar `create`) |
| creator_wallet | varchar(44) | seed del PDA |
| consortium_pda / fund_vault | varchar(44) | |
| representative_company_id | uuid FK | Art. 1465 |
| status | consortium_status default 'DRAFT' | |
| deadline_at | timestamptz | límite para firmar y fondear |
| fund_total | bigint | suma de los aportes |
| local_share_bps | smallint | calculado |
| bid_guarantee_policy | text | número de póliza (dato, no se custodia) |
| reserve_bps | smallint default 0 | (P1, cascada) % del neto que va a la reserva |
| reserve_vault | varchar(44) | (P1, cascada) PDA `["reserve_vault", consortium]` |
| expense_payees | jsonb default '[]' | (P1, cascada) `[{ wallet, label }]`, máximo 4; igual al campo on-chain |
| contract_draft_id | uuid FK | versión aprobada |
| contract_hash | char(64) | |
| tender_ref_hash | char(64) | |
| create_tx / outcome_tx | varchar(88) | |
| last_reconciled_at | timestamptz | |

### `consortium_members`
| col | tipo | notas |
|---|---|---|
| consortium_id, company_id | PK compuesta | |
| member_wallet | varchar(44) | authority de la empresa |
| share_bps | smallint | suma = 10000 (check en el service y on-chain) |
| fund_amount | bigint | aporte requerido |
| position | smallint | orden en `members[]` on-chain (importa para el remanente) |
| signed_at / sign_tx | timestamptz / varchar(88) | |
| deposited | bigint default 0 | |
| refunded_at / refund_tx | | |

### `contract_drafts`
`id, consortium_id FK, version int, content_md text, pdf_blob_path, sha256 char(64), ai_model, prompt_version, frozen boolean default false, created_by`. Único `(consortium_id, version)`.

### `contract_approvals`
`draft_id FK, company_id FK, user_id FK, approved_at`, PK `(draft_id, company_id)`.

### `payments`
| col | tipo | notas |
|---|---|---|
| id | uuid PK | |
| consortium_id | uuid FK | |
| reference | text | n.º de certificado de obra |
| reference_hash | char(64) | |
| amount / fee_amount | bigint | neto pagado / fee de la plataforma |
| reserve_amount | bigint default 0 | (P1, cascada) lo que fue al reserve vault |
| payer_wallet | varchar(44) | |
| status | payment_status | |
| tx_signature | varchar(88) unique | |
| confirmed_at | timestamptz | |

Único `(consortium_id, reference_hash)`, que evita registrar dos veces el mismo certificado (también se chequea on-chain con el evento).

### `payment_shares`
`payment_id FK, company_id FK, member_wallet, amount bigint`, PK `(payment_id, company_id)`.

### `expenses` (P1, cascada)
`id, consortium_id FK, payee_wallet varchar(44), amount bigint, reference text, reference_hash char(64), tx_signature varchar(88) unique, paid_at timestamptz`. Se escribe solo desde `tx/confirm` con el evento `ExpensePaid`.

### `tx_log`
`signature varchar(88) PK, kind tx_kind, entity_type, entity_id uuid, actor_user_id, slot bigint, status ('CONFIRMED'|'FAILED'|'MISMATCH'), event jsonb, verified_at`.

### `reconciliation_runs` (la escribe el checkeo de Mayko)
`id, scope ('all'|'consortium'|'company'), entity_id null, started_at, finished_at, checked int, mismatches int, report jsonb`.

### `voice_summaries`
`consortium_id, contract_hash, blob_path`, PK `(consortium_id, contract_hash)`.

### `audit_log`
`id, actor_user_id, action, entity_type, entity_id, data jsonb, ip, created_at`. Solo inserción.

### `rate_limits`
`key text PK, window_start timestamptz, count int`.

## 5. Diagrama (relaciones)
```
users ─< company_members >─ companies ─< company_documents
                               │  └──< attestations
tenders ─< consortia ─< consortium_members >─ companies
              ├─< contract_drafts ─< contract_approvals
              ├─< payments ─< payment_shares
              └─ voice_summaries
tx_log, reconciliation_runs, audit_log, rate_limits, auth_nonces (transversales)
```

## 6. Reglas de integridad
- `consortia.status` desde `OPEN` en adelante **solo** cambia por `TxConfirmationService` o `ReconciliationService` (cuando detecta un estado on-chain más nuevo).
- `contract_drafts.frozen = true` cuando aprueban todos; después solo se puede crear una versión nueva si `status = DRAFT`.
- Las attestations no se borran: se marcan `SUPERSEDED` o `REVOKED`.

## 7. Criterios de aceptación
- [ ] `pnpm db:generate && pnpm db:migrate` contra Neon sin errores.
- [ ] `pnpm db:seed` deja la demo lista (3 empresas verificables, 1 minera, 1 pliego).
- [ ] Los repos tienen tipos inferidos de Drizzle y no hay SQL armado concatenando strings.
- [ ] Índices: `companies(cuit)`, `consortium_members(member_wallet)`, `payments(consortium_id)`, `tx_log(entity_id)`.
