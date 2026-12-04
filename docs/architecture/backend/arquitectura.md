# Backend — Arquitectura

App Hono en `apps/backend` (runtime **Node.js**, porque usa crypto, Drizzle y Blob), desplegada como Vercel Functions en su propio proyecto. La web la expone en el mismo origen reenviando `/api/*` con un rewrite a `BACKEND_URL` ([ADR 0006](../../adr/0006-backend-como-app-propia.md)).

## 1. Capas

```
Router Hono (src/app.ts) → handler (src/routes/**/route.ts)
  └─ withApi(): sesión, RBAC, validación zod, manejo de errores, audit
      └─ Service (src/services/*)        ← lógica de negocio (clases)
          ├─ Repository (src/repos/*)    ← Drizzle sobre Neon
          ├─ Integrations (src/integrations/*): Blob, AI, Firecrawl, ElevenLabs
          └─ Chain (src/chain/*)         ← armado de ix, verificación y reconciliación
```

Reglas:
- Los handlers no tienen lógica: parsean, llaman a un service y serializan.
- Los services reciben dependencias por constructor (inyección manual en `src/container.ts`). Esto permite testearlos con repos falsos.
- Toda respuesta es JSON `{ data }` o `{ error: { code, message, details? } }`.
- Los errores de dominio usan `AppError(code, httpStatus)`. Códigos: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `CHAIN_MISMATCH`, `TX_NOT_CONFIRMED`, `RATE_LIMITED`, `INTERNAL`.
- Los schemas zod de request/response viven en `packages/shared/src/api/` y los importa el front: un único contrato.

## 2. Estructura de carpetas

```
apps/backend/src/
├─ index.ts                    # export default de la app (entrada de Vercel)
├─ app.ts                      # router Hono: monta cada handler de routes/
├─ dev.ts                      # servidor local (@hono/node-server)
├─ routes/                     # endpoints (§4), un route.ts por ruta
├─ http/withApi.ts             # wrapper: auth, rbac, zod, errores, rate limit
├─ container.ts                # construye services con sus dependencias
├─ env.ts                      # validación zod de process.env (falla al arrancar si falta algo)
├─ errors.ts
├─ services/                   # ver clases.md
├─ repos/
├─ integrations/
└─ chain/

packages/shared/src/           # compartido con la web
├─ api/                        # schemas zod por recurso
├─ hashing.ts                  # root_hash, contract_hash, commitments (front y back)
├─ domain.ts                   # enums: CompanyStatus, ConsortiumStatus, DocType...
└─ mocks/                      # fixtures para que el front avance sin backend
```

## 3. Flujos principales

### 3.1 Login (SIWS)
`GET /api/auth/nonce?wallet=` → el front firma el mensaje con `signMessage` → `POST /api/auth/verify` → cookie de sesión. Detalle en [seguridad](seguridad.md#2-autenticación-siws).

### 3.2 Pasaporte KYB
1. `POST /api/companies` crea la empresa (estado `PENDING_VERIFICATION`) y vincula la wallet del usuario como `authority`.
2. `POST /api/companies/:id/documents` (multipart, PDF ≤ 4 MB): cifra, sube a Blob, guarda hash y salt.
3. El attester revisa en `GET /api/attester/queue` y aprueba con `POST /api/attester/companies/:id/approve`. El backend calcula el `root_hash`, firma `attest_company` con la keypair del attester, espera la confirmación y guarda la attestation. Estado `VERIFIED`.
4. Revocar: `POST /api/attester/companies/:id/revoke` → `revoke_attestation`.

### 3.3 Licitación + Sala de Armado
1. `POST /api/tenders` con `{ url }` (Firecrawl) o un PDF. La IA extrae los requisitos (schema zod `TenderRequirements`).
2. `POST /api/consortia` crea el borrador: licitación, socios (company ids), bps y aporte por socio, representante y deadline.
3. `GET /api/consortia/:id/compatibility` calcula el cupo local, los requisitos cubiertos o faltantes y las attestations vigentes.
4. `POST /api/consortia/:id/contract/generate` → la IA completa la plantilla Art. 1464, se genera el PDF y se calcula el `contract_hash`. Se guarda como nueva versión.
5. `POST /api/consortia/:id/contract/approve` → aprobación de cada socio. Cuando aprueban todos, el draft queda congelado.
6. `POST /api/consortia/:id/voice-summary` → mp3 de ElevenLabs (cacheado en Blob).

### 3.4 On-chain (patrón *prepare → sign → confirm*)
1. `POST /api/consortia/:id/tx/create` → devuelve la instrucción serializada (o la tx sin firmar, en base64) de `create_consortium`.
2. El front firma y envía con la wallet.
3. `POST /api/tx/confirm { signature, kind, entityId }` → `ChainVerifier.verify()` comprueba programa, instrucción, cuentas, éxito y evento → `ConsortiumService` actualiza la BD.

Lo mismo vale para `sign_and_fund`, `withdraw_before_seal`, `refund_if_expired`, `set_outcome`, `release_fund` y `distribute_payment`.

### 3.5 Cobro simulado
Rol Minera: `POST /api/consortia/:id/payments/prepare { reference, amount }` → tx `distribute_payment` (referencia = hash del número de certificado) → firma → `tx/confirm` → se guardan `payments` y `payment_shares`.

(cascada) El borrador del consorcio (`PATCH /consortia/:id`) suma `reserveBps` y `expensePayees` (máximo 4, obligatorio si `reserveBps > 0`), que se pasan a `create_consortium`. `payments.reserve_amount` guarda lo que fue a la reserva. Los gastos comunes: `POST /api/consortia/:id/tx/expense { payeeWallet, amount, reference }` (solo el representante) → `pay_expense` → `tx/confirm` → tabla `expenses`.

### 3.6 Matcheo de socios
`POST /api/tenders/:id/matches` → `MatchingService.propose(tenderId)`:
1. **Filtro duro (código):** empresas `VERIFIED` con attestation `ACTIVE` que vence después del deadline del pliego y que cubren al menos un requisito (rubro, flota, certificación o experiencia, según `companies.capabilities`).
2. **IA:** `AiService.proposeConsortia(requirements, candidates)` con `generateObject` y el schema zod `MatchProposal[]` (`{ companyIds, suggestedBps, rationale, coveredRequirements, missingRequirements }`), máximo 3 propuestas.
3. **Validación por código** de cada propuesta: Σbps = 10000, local ≥ 3000 y empresas dentro de los candidatos. Las que no cumplen se descartan.
4. **Fallback determinístico** si la IA falla o no queda ninguna válida: greedy por cobertura de requisitos, priorizando empresas locales hasta llegar al 30%.

No se persiste (se calcula a pedido). Para que el matcheo luzca, el seed pasa a **10–12 empresas** con capacidades variadas.

### 3.7 Yield simulado
`GET /api/consortia/:id/yield` → `{ principal, apyBps, accrued, since, simulated: true }`, con `accrued = fund_total × SIMULATED_APY_BPS / 10000 × días desde Sealed / 365`. Solo lectura, no toca la cadena. `SIMULATED_APY_BPS` por env (por defecto 500 = 5%).

## 4. API REST

Todas bajo `/api`. Auth: 🔓 pública · 👤 sesión · 🏢 miembro de la empresa/consorcio · 🛡 attester · ⏰ cron (secreto).

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| GET | `/auth/nonce` | 🔓 | nonce SIWS |
| POST | `/auth/verify` | 🔓 | verifica la firma y crea la sesión |
| POST | `/auth/logout` | 👤 | cierra la sesión |
| GET | `/me` | 👤 | usuario + empresas + rol |
| POST | `/companies` | 👤 | crear empresa |
| GET | `/companies` | 👤 | directorio (filtros: `verified`, `local`, `rubro`, `q`) |
| GET | `/companies/:id` | 👤 | perfil público (flags, vigencias, attestation) |
| PATCH | `/companies/:id` | 🏢 | editar datos |
| POST | `/companies/:id/documents` | 🏢 | subir documento cifrado |
| GET | `/companies/:id/documents` | 🏢/🛡 | listar documentos (metadatos) |
| GET | `/documents/:id/download` | 🏢/🛡 | descifrar y devolver en stream |
| GET | `/attester/queue` | 🛡 | empresas pendientes |
| POST | `/attester/companies/:id/approve` | 🛡 | emite la attestation on-chain |
| POST | `/attester/companies/:id/reject` | 🛡 | rechaza con motivo |
| POST | `/attester/companies/:id/revoke` | 🛡 | revoca on-chain |
| POST | `/tenders` | 👤 | cargar pliego (URL o PDF) + extracción IA |
| GET | `/tenders` / `/tenders/:id` | 👤 | listar / detalle |
| POST | `/tenders/:id/matches` | 👤 | propone 2–3 consorcios posibles (filtro + IA) |
| POST | `/consortia` | 👤 | crear borrador |
| GET | `/consortia` / `/consortia/:id` | 🏢 | mis consorcios / detalle (estado BD + on-chain) |
| PATCH | `/consortia/:id` | 🏢 | editar borrador (socios, bps, aportes, deadline) |
| GET | `/consortia/:id/compatibility` | 🏢 | cupo, requisitos, vigencias |
| POST | `/consortia/:id/contract/generate` | 🏢 | generar contrato IA |
| GET | `/consortia/:id/contract` | 🏢 | versiones + diff |
| POST | `/consortia/:id/contract/approve` | 🏢 | aprobar versión |
| POST | `/consortia/:id/voice-summary` | 🏢 | audio ElevenLabs |
| POST | `/consortia/:id/tx/:action` | 🏢 | prepara una tx (`create`, `sign-fund`, `withdraw`, `refund`, `outcome`, `release`; A futuro: `expense`) |
| GET | `/consortia/:id/yield` | 🏢 | rendimiento estimado (simulado) del Fondo Común |
| GET | `/consortia/:id/expenses` | 🏢 | saldo de la reserva y gastos pagados |
| POST | `/consortia/:id/payments/prepare` | 👤 (rol minera demo) | prepara `distribute_payment` |
| GET | `/consortia/:id/payments` | 🏢 | historial de cobros y reparto |
| POST | `/tx/confirm` | 👤 | verifica la tx y actualiza la BD |
| GET | `/verify/:pda` | 🔓 | datos públicos del QR (BD + on-chain, sin datos sensibles) |
| POST | `/devnet/faucet` | 👤 | SOL + USDC de prueba (solo Devnet, con rate limit) |
| GET | `/cron/reconcile` | ⏰ | reconciliación BD ↔ cadena |
| GET | `/health` | 🔓 | estado de BD, RPC y Blob |

## 5. Integraciones

| Integración | Uso | Fallback |
|---|---|---|
| Neon | toda la persistencia | — |
| Vercel Private Blob | PDFs cifrados, contratos, mp3 | — |
| Solana RPC (Devnet) | lectura de cuentas, verificación de tx, envío de tx del attester | segundo RPC en `SOLANA_RPC_URL_FALLBACK` |
| AI SDK | extracción del pliego, completar el contrato | respuesta cacheada del pliego de demo |
| Firecrawl | scrapear el pliego desde una URL | PDF local subido |
| ElevenLabs | resumen de voz | mp3 pre-generado en `public/demo/` |
