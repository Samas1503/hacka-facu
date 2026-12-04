# Backend — Seguridad

Responsable: **Samas**. Modelo de amenazas del MVP (Devnet, datos sintéticos), sin perder de vista el camino a producción.

## 1. Activos y amenazas

| Activo | Amenaza | Mitigación |
|---|---|---|
| Legajos (balances, ART, AFIP) | filtración, acceso indebido | cifrado AES-256-GCM, Blob privado, descarga solo por API con RBAC |
| Identidad de la empresa | alguien reclama el CUIT de otra | estado `UNCLAIMED/PENDING_VERIFICATION` hasta que lo apruebe el attester |
| Keypair del attester | robo → attestations falsas | solo Devnet, env de Vercel cifrada, único consumidor `AttesterSigner`; P2: KMS |
| Sesión | robo de cookie, CSRF | httpOnly + Secure + SameSite=Lax + chequeo de `Origin` en mutaciones |
| Estado BD vs cadena | el cliente miente un estado | `tx/confirm` verifica todo en el RPC; la BD nunca confía en el cliente |
| Contrato IA | prompt injection desde el pliego | texto delimitado como dato, salida con schema zod, cláusulas fijas |
| Info competitiva | socios y montos visibles on-chain antes de abrir sobres | sin CUIT ni razón social on-chain, solo pubkeys y hashes con salt |
| Faucet | abuso | rate limit por wallet e IP, solo con `SOLANA_CLUSTER=devnet` |

## 2. Autenticación (SIWS)
1. `GET /api/auth/nonce?wallet=<base58>` → guarda `{ nonce, wallet, expiresAt: +5min, used: false }`.
2. Mensaje a firmar (texto exacto, armado en `packages/shared/src/siws.ts`):
   ```
   hacka-facu quiere que inicies sesión con tu cuenta de Solana:
   <wallet>

   URI: <NEXT_PUBLIC_APP_URL>
   Chain: solana:devnet
   Nonce: <nonce>
   Issued At: <ISO>
   ```
3. `POST /api/auth/verify { wallet, signature(base58), nonce }` → verifica ed25519 con `@solana/kit` (`verifySignature`), comprueba que el nonce no esté vencido ni usado y que corresponda a la wallet, lo marca como usado, hace upsert del usuario y emite el JWT.
4. JWT (`jose`, HS256, `SESSION_SECRET` ≥ 32 bytes): `{ sub: userId, wallet, role, iat, exp: 12h }`.

## 3. Autorización (RBAC)

| Rol | Cómo se obtiene | Puede |
|---|---|---|
| `user` | login | crear empresas, ver el directorio, cargar pliegos |
| miembro de empresa | `company_members` | documentos de su empresa, consorcios donde participa |
| `attester` | wallet en `ATTESTER_ADMIN_WALLETS` | cola, aprobar, rechazar, revocar, descargar documentos para revisión |
| minera (demo) | flag `isDemoMinera` en usuarios seed | `payments/prepare` |
| público | — | `/verify/:pda`, landing |

`withApi({ auth: 'user' | 'attester' | 'public' | 'cron', member?: 'company' | 'consortium' })` aplica las reglas. El chequeo de pertenencia se hace siempre en el service, no solo en la UI.

## 4. Datos y archivos
- Solo se aceptan PDFs (magic bytes `%PDF-`) de hasta **4 MB**: el body de una Vercel Function tiene un límite de 4,5 MB.
- Cifrado: `CryptoService` con AES-256-GCM, IV de 12 bytes por archivo y `authTag` guardado en BD. La clave es `DOC_ENCRYPTION_KEY` (32 bytes en base64).
- **Honestidad del modelo:** el operador puede descifrar (lo necesita para revisar). Así se dice en la UI y el pitch. P2: cifrado del lado del cliente con clave por empresa.
- Blob privado con rutas UUID, sin nombres originales ni PII en la ruta.
- Ley 25.326: checkbox de consentimiento al subir documentos (se guarda `consentAt`), minimización (solo los datos necesarios en claro), borrado de documentos (P1) y banner de "datos sintéticos" en la demo.
- On-chain **nunca** van CUIT, razón social, nombres de personas ni montos de oferta. Solo commitments y hashes.

## 5. Hashing y commitments
Implementado en `packages/shared/src/hashing.ts` (lo usan el backend y el checkeo de Mayko). Todo con SHA-256 y salida de 32 bytes.

| Valor | Fórmula | Dónde se usa |
|---|---|---|
| `fileSha256` | `sha256(pdfBytes)` | BD |
| `saltedHash` | `sha256(salt(16B) ‖ fileSha256)` | BD; evita adivinar el hash de documentos estándar |
| `rootHash` | `sha256(concat(saltedHash_i ordenados por docType ASC, luego id ASC))` sobre los documentos **vigentes y aprobados** | `CompanyAttestation.root_hash` |
| `cuitCommitment` | `sha256(CUIT_PEPPER ‖ cuitSoloDígitos)` | `CompanyAttestation.cuit_commitment` |
| `contractHash` | `sha256(pdfBytes del contrato aprobado)` | `Consortium.contract_hash`; se recalcula en el navegador en `/verify` |
| `tenderRefHash` | `sha256(tenderId ‖ title)` | `Consortium.tender_ref_hash` |
| `referenceHash` | `sha256("CERT:" ‖ consortiumId ‖ ":" ‖ reference)` | `distribute_payment.reference_hash` |

## 6. Hardening
- **Headers** (`next.config` / middleware): CSP con `connect-src` limitado al RPC, Blob y la API; `X-Frame-Options: DENY`; `Referrer-Policy: strict-origin-when-cross-origin`; HSTS.
- **CSRF:** SameSite=Lax + validar que `Origin` coincida con `NEXT_PUBLIC_APP_URL` en métodos que no sean GET.
- **Rate limit:** tabla `rate_limits` en Neon (ventana fija) para `auth/*`, `faucet`, `tenders` (IA), `contract/generate` y `tenders/:id/matches` (IA, P1). P1: Upstash si se agrega.
- **Validación:** zod en todos los inputs. Las pubkeys se validan con `isAddress()` de Kit.
- **Datos on-chain como no confiables:** chequear owner, discriminator y tamaño antes de decodificar. Nunca meter datos on-chain en prompts.
- **Logs:** nunca loguear secretos, documentos ni el CUIT completo. Los errores van con `requestId`.
- **Cron:** `/api/cron/reconcile` exige el header `Authorization: Bearer ${CRON_SECRET}` (Vercel Cron lo envía).
- **Dependencias:** usar versiones publicadas hace más de 7 días, lockfile commiteado y `pnpm audit` antes del deploy.

## 7. Variables de entorno

| Variable | Scope | Descripción |
|---|---|---|
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | server | Neon (las inyecta la integración) |
| `BLOB_STORE_ID` (+ OIDC automático) | server | store privado de Vercel Blob |
| `SESSION_SECRET` | server | JWT, ≥ 32 bytes |
| `DOC_ENCRYPTION_KEY` | server | AES-256, 32 bytes en base64 |
| `CUIT_PEPPER` | server | pepper del commitment |
| `ATTESTER_SECRET_KEY` | server | keypair del attester (base58, **solo Devnet**) |
| `ATTESTER_ADMIN_WALLETS` | server | wallets con rol attester en el dashboard (CSV) |
| `USDC_MINT_AUTHORITY_SECRET` | server | mint authority del USDC de prueba (faucet) |
| `CRON_SECRET` | server | cron |
| `SIMULATED_APY_BPS` | server | (P1) APY del yield simulado, por defecto 500 (5%) |
| `AI_MODEL` + key del proveedor (`AI_GATEWAY_API_KEY` u otra) | server | IA |
| `FIRECRAWL_API_KEY`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | server | sponsors |
| `SOLANA_RPC_URL`, `SOLANA_RPC_URL_FALLBACK`, `SOLANA_CLUSTER` | server | RPC |
| `NEXT_PUBLIC_SOLANA_RPC_URL`, `NEXT_PUBLIC_PROGRAM_ID`, `NEXT_PUBLIC_USDC_MINT`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DEMO_MODE` | client | config pública |
| `NEXT_PUBLIC_DEMO_WALLETS` | client | keypairs burner de la demo. **Expuestas a propósito, solo Devnet con fondos de prueba**; si `SOLANA_CLUSTER != devnet` la app no arranca |

Se commitea un `.env.example` sin valores. Los secretos se cargan solo en Vercel y en `.env.local`, que va en `.gitignore`.

## 8. Criterios de aceptación
- [ ] Login SIWS: una firma inválida, un nonce vencido o uno reusado se rechazan (tests).
- [ ] Un usuario no puede descargar documentos de otra empresa (test).
- [ ] Los documentos en Blob están cifrados: descargarlos directo del store da bytes ilegibles.
- [ ] Ningún dato sensible on-chain (lo revisa el checkeo de Mayko).
- [ ] Headers de seguridad presentes en producción.
- [ ] El faucet y la IA tienen rate limit.
