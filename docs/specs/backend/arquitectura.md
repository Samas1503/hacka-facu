# Backend — Arquitectura

Responsable: **Samas**. Corre dentro de `apps/web` como Route Handlers de Next.js (runtime **Node.js**, no Edge, porque usa crypto, Drizzle y Blob), desplegado como Vercel Functions.

## 1. Capas

```
Route Handler (src/app/api/**/route.ts)
  └─ withApi(): sesión, RBAC, validación zod, manejo de errores, audit
      └─ Service (packages/backend/src/services/*)        ← lógica de negocio (clases)
          ├─ Repository (packages/backend/src/repos/*)    ← Drizzle sobre Neon
          ├─ Integrations (packages/backend/src/integrations/*): Blob, AI, Firecrawl, ElevenLabs
          └─ Chain (packages/backend/src/chain/*)         ← Mayko: armado de ix, verificación y reconciliación
```

Reglas:
- Los handlers no tienen lógica: parsean, llaman a un service y serializan.
- Los services reciben dependencias por constructor (inyección manual en `packages/backend/src/container.ts`). Esto permite testearlos con repos falsos.
- Toda respuesta es JSON `{ data }` o `{ error: { code, message, details? } }`.
- Los errores de dominio usan `AppError(code, httpStatus)`. Códigos: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION`, `CONFLICT`, `CHAIN_MISMATCH`, `TX_NOT_CONFIRMED`, `RATE_LIMITED`, `INTERNAL`.
- Los schemas zod de request/response viven en `packages/shared/src/api/` y los importa el front: un único contrato.

## 2. Estructura de carpetas

```
apps/web/src/
├─ app/api/                    # endpoints (§4)
├─ server/
│  ├─ container.ts             # construye services con sus dependencias
│  ├─ env.ts                   # validación zod de process.env (falla al arrancar si falta algo)
│  ├─ http/withApi.ts          # wrapper: auth, rbac, zod, errores, rate limit
│  ├─ errors.ts
│  ├─ services/                # ver clases.md
│  ├─ repos/
│  ├─ integrations/
│  └─ chain/                   # Mayko
└─ shared/
   ├─ api/                     # schemas zod por recurso
   ├─ hashing.ts               # root_hash, contract_hash, commitments (front y back)
   ├─ domain.ts                # enums: CompanyStatus, ConsortiumStatus, DocType...
   └─ mocks/                   # fixtures para que el front avance sin backend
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

(P1, cascada) El borrador del consorcio (`PATCH /consortia/:id`) suma `reserveBps` y `expensePayees` (máximo 4, obligatorio si `reserveBps > 0`), que se pasan a `create_consortium`. `payments.reserve_amount` guarda lo que fue a la reserva. Los gastos comunes: `POST /api/consortia/:id/tx/expense { payeeWallet, amount, reference }` (solo el representante) → `pay_expense` → `tx/confirm` → tabla `expenses`.

### 3.6 Matcheo de socios (P1)
`POST /api/tenders/:id/matches` → `MatchingService.propose(tenderId)`:
1. **Filtro duro (código):** empresas `VERIFIED` con attestation `ACTIVE` que vence después del deadline del pliego y que cubren al menos un requisito (rubro, flota, certificación o experiencia, según `companies.capabilities`).
2. **IA:** `AiService.proposeConsortia(requirements, candidates)` con `generateObject` y el schema zod `MatchProposal[]` (`{ companyIds, suggestedBps, rationale, coveredRequirements, missingRequirements }`), máximo 3 propuestas.
3. **Validación por código** de cada propuesta: Σbps = 10000, local ≥ 3000 y empresas dentro de los candidatos. Las que no cumplen se descartan.
4. **Fallback determinístico** si la IA falla o no queda ninguna válida: greedy por cobertura de requisitos, priorizando empresas locales hasta llegar al 30%.

No se persiste (se calcula a pedido). Para que el matcheo luzca, el seed pasa a **10–12 empresas** con capacidades variadas.

### 3.7 Yield simulado (P1)
`GET /api/consortia/:id/yield` → `{ principal, apyBps, accrued, since, simulated: true }`, con `accrued = fund_total × SIMULATED_APY_BPS / 10000 × días desde Sealed / 365`. Solo lectura, no toca la cadena. `SIMULATED_APY_BPS` por env (por defecto 500 = 5%).

## 4. API REST

Todas bajo `/api`. Auth: 🔓 pública · 👤 sesión · 🏢 miembro de la empresa/consorcio · 🛡 attester · ⏰ cron (secreto).

| Método | Ruta | Auth | Descripción | Prioridad |
|---|---|---|---|---|
| GET | `/auth/nonce` | 🔓 | nonce SIWS | P0 |
| POST | `/auth/verify` | 🔓 | verifica la firma y crea la sesión | P0 |
| POST | `/auth/logout` | 👤 | cierra la sesión | P0 |
| GET | `/me` | 👤 | usuario + empresas + rol | P0 |
| POST | `/companies` | 👤 | crear empresa | P0 |
| GET | `/companies` | 👤 | directorio (filtros: `verified`, `local`, `rubro`, `q`) | P0 |
| GET | `/companies/:id` | 👤 | perfil público (flags, vigencias, attestation) | P0 |
| PATCH | `/companies/:id` | 🏢 | editar datos | P1 |
| POST | `/companies/:id/documents` | 🏢 | subir documento cifrado | P0 |
| GET | `/companies/:id/documents` | 🏢/🛡 | listar documentos (metadatos) | P0 |
| GET | `/documents/:id/download` | 🏢/🛡 | descifrar y devolver en stream | P0 |
| GET | `/attester/queue` | 🛡 | empresas pendientes | P0 |
| POST | `/attester/companies/:id/approve` | 🛡 | emite la attestation on-chain | P0 |
| POST | `/attester/companies/:id/reject` | 🛡 | rechaza con motivo | P1 |
| POST | `/attester/companies/:id/revoke` | 🛡 | revoca on-chain | P0 |
| POST | `/tenders` | 👤 | cargar pliego (URL o PDF) + extracción IA | P0 |
| GET | `/tenders` / `/tenders/:id` | 👤 | listar / detalle | P0 |
| POST | `/tenders/:id/matches` | 👤 | propone 2–3 consorcios posibles (filtro + IA) | P1 |
| POST | `/consortia` | 👤 | crear borrador | P0 |
| GET | `/consortia` / `/consortia/:id` | 🏢 | mis consorcios / detalle (estado BD + on-chain) | P0 |
| PATCH | `/consortia/:id` | 🏢 | editar borrador (socios, bps, aportes, deadline) | P0 |
| GET | `/consortia/:id/compatibility` | 🏢 | cupo, requisitos, vigencias | P0 |
| POST | `/consortia/:id/contract/generate` | 🏢 | generar contrato IA | P0 |
| GET | `/consortia/:id/contract` | 🏢 | versiones + diff | P1 |
| POST | `/consortia/:id/contract/approve` | 🏢 | aprobar versión | P0 |
| POST | `/consortia/:id/voice-summary` | 🏢 | audio ElevenLabs | P1 |
| POST | `/consortia/:id/tx/:action` | 🏢 | prepara una tx (`create`, `sign-fund`, `withdraw`, `refund`, `outcome`, `release`; P1: `expense`) | P0 |
| GET | `/consortia/:id/yield` | 🏢 | rendimiento estimado (simulado) del Fondo Común | P1 |
| GET | `/consortia/:id/expenses` | 🏢 | saldo de la reserva y gastos pagados | P1 |
| POST | `/consortia/:id/payments/prepare` | 👤 (rol minera demo) | prepara `distribute_payment` | P0 |
| GET | `/consortia/:id/payments` | 🏢 | historial de cobros y reparto | P0 |
| POST | `/tx/confirm` | 👤 | verifica la tx y actualiza la BD | P0 |
| GET | `/verify/:pda` | 🔓 | datos públicos del QR (BD + on-chain, sin datos sensibles) | P0 |
| POST | `/devnet/faucet` | 👤 | SOL + USDC de prueba (solo Devnet, con rate limit) | P0 |
| GET | `/cron/reconcile` | ⏰ | reconciliación BD ↔ cadena | P1 |
| GET | `/health` | 🔓 | estado de BD, RPC y Blob | P1 |

## 5. Integraciones

| Integración | Uso | Fallback |
|---|---|---|
| Neon | toda la persistencia | — |
| Vercel Private Blob | PDFs cifrados, contratos, mp3 | — |
| Solana RPC (Devnet) | lectura de cuentas, verificación de tx, envío de tx del attester | segundo RPC en `SOLANA_RPC_URL_FALLBACK` |
| AI SDK | extracción del pliego, completar el contrato | respuesta cacheada del pliego de demo |
| Firecrawl | scrapear el pliego desde una URL | PDF local subido |
| ElevenLabs | resumen de voz | mp3 pre-generado en `public/demo/` |

## 6. Criterios de aceptación (arquitectura)
- [ ] `pnpm dev` levanta la app con `.env.local` y valida las env con zod.
- [ ] El deploy en Vercel funciona con Neon y Blob conectados.
- [ ] Todos los endpoints P0 existen con schemas zod compartidos y devuelven errores con el formato estándar.
- [ ] `packages/shared/src/mocks` cubre los endpoints P0 para el front.
- [ ] Ningún endpoint cambia un estado on-chain en la BD sin pasar por `tx/confirm`.
