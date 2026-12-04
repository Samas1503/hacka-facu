# Backend — Clases

Responsable: **Samas** (salvo `chain/*`, que es de **Mayko**). TypeScript, un service por agregado y dependencias por constructor.

## 1. Mapa de clases

```
AuthService ──── UserRepo, NonceRepo, SessionManager
CompanyService ─ CompanyRepo, AuditService
DocumentService  DocumentRepo, CryptoService, StorageService, HashingService
AttestationService  AttestationRepo, CompanyRepo, HashingService, AttesterSigner, ChainVerifier*
TenderService ── TenderRepo, ScraperService, AiService, StorageService
ContractService  ContractDraftRepo, AiService, PdfService, HashingService, StorageService
ConsortiumService  ConsortiumRepo, MemberRepo, ContractService, TxBuilder*, ChainVerifier*
PaymentService ─ PaymentRepo, ExpenseRepo (P1), TxBuilder*, ChainVerifier*
MatchingService (P1)  CompanyRepo, AttestationRepo, TenderRepo, AiService
YieldService (P1) ConsortiumRepo
TxConfirmationService  ChainVerifier*, ConsortiumService, PaymentService, AttestationService, TxLogRepo
FaucetService ── AttesterSigner (payer Devnet), FaucetRepo
VoiceService ─── ElevenLabsClient, StorageService
AuditService ─── AuditRepo
ReconciliationService*  ChainReader*, repos
(* = Mayko, en packages/backend/src/chain/)
```

## 2. Servicios (Samas)

### `AuthService`
- `issueNonce(wallet): { nonce, message, expiresAt }`: nonce aleatorio de 32 bytes que vence a los 5 minutos.
- `verify({ wallet, signature, nonce }): Session`: verifica la firma ed25519 del mensaje SIWS, marca el nonce como usado y hace upsert del usuario.
- `getSession(req) / logout()`.

### `SessionManager`
- `sign(payload) / verify(token)` con `jose` (HS256, `SESSION_SECRET`). Cookie `session`: httpOnly, Secure, SameSite=Lax, 12 h.

### `CompanyService`
- `create(userId, { legalName, cuit, rubro, isLocalJujuy, authorityWallet, capabilities? })` (`capabilities` es P1, para el matcheo; se puede editar después con `PATCH`). Valida el dígito verificador del CUIT y que no esté ya reclamado (si lo está, devuelve `CONFLICT` y queda `UNCLAIMED` hasta que lo valide el attester). Calcula `cuitCommitment`.
- `list(filters)`, `getPublicProfile(id)` (nunca devuelve el CUIT completo a quien no es miembro: `30-XXXXXXXX-9`).
- `setStatus(id, status, actor)`.

### `DocumentService`
- `upload(companyId, file, { docType, issuedAt, expiresAt })`: valida magic bytes `%PDF` y tamaño ≤ 4 MB, calcula `fileSha256`, `salt` y `saltedHash`, cifra y sube.
- `list(companyId)`, `download(docId, actor)`: chequea permisos, descifra y hace stream.
- `currentRootHash(companyId)`: delega en `HashingService.rootHash(docs vigentes)`.

### `CryptoService`
- `encrypt(buf): { ciphertext, iv, authTag }` / `decrypt(...)`: AES-256-GCM con `DOC_ENCRYPTION_KEY` y un IV aleatorio de 12 bytes por archivo. Interfaz preparada para clave por empresa (P2).

### `StorageService`
- `putPrivate(path, buf, contentType)`, `get(path)`, `delete(path)` sobre `@vercel/blob` con `access: 'private'`. Las rutas son `docs/{companyId}/{uuid}.bin`, sin nombres originales.

### `HashingService` (implementado en `packages/shared/src/hashing.ts`)
- `saltedHash(salt, fileSha256)`, `rootHash(docs)`, `contractHash(pdfBytes)`, `cuitCommitment(cuit)`, `referenceHash(reference)`. Fórmulas en [seguridad §5](seguridad.md#5-hashing-y-commitments).

### `AttestationService`
- `approve(companyId, attesterUser)`: exige los documentos obligatorios vigentes (`AFIP_LIBRE_DEUDA`, `ART`, `REG_290` si es local), calcula `rootHash` y `expiresAt` (el vencimiento más próximo entre los docs), arma `attest_company` (o `refresh_attestation` si ya existe), firma con `AttesterSigner`, envía y confirma con `ChainVerifier`, guarda la attestation y pasa la empresa a `VERIFIED`.
- `revoke(companyId, reason)`.
- `expireStale()`: lo llama el cron; marca `EXPIRED` en la BD lo que venció.

### `AttesterSigner`
- Carga `ATTESTER_SECRET_KEY` (solo Devnet) y expone `signAndSend(instructions)`. Ninguna otra clase toca la clave. P2: reemplazarlo por Solana Keychain (KMS).

### `TenderService`
- `createFromUrl(url)`: `ScraperService.scrape(url)` (Firecrawl) → `AiService.extractRequirements(text)`.
- `createFromPdf(file)`: extrae el texto del PDF → IA.
- Resultado `TenderRequirements` (zod): `{ title, miningCompany, deadline, requiredLocalBps, minFleet: { trucks, machines }, requiredCertifications[], requiredExperienceYears, requiredServices[], bidGuaranteePct, estimatedAmountUsd }`. Usa las mismas unidades que `companies.capabilities` (`{ fleet: { trucks, machines }, certifications[], experienceYears, services[] }`) para que el matcheo compare campo a campo. El schema `Capabilities` vive en `packages/shared/src/domain.ts`.

### `AiService`
- `extractRequirements(text)`, `fillContract(template, data)`. Usa `generateObject` del AI SDK con schema zod. El texto del pliego va **delimitado como dato**, con una instrucción de ignorar órdenes que contenga. Se guardan `model` y `promptVersion`.

### `ContractService`
- `generate(consortiumId)`: arma `ContractData` (socios, bps, aportes, representante, objeto, cláusulas de indemnidad y contribución) → `AiService.fillContract(TEMPLATE_UTE_1464)` → `PdfService.render(markdown)` → `contractHash` → nueva versión.
- `approve(consortiumId, version, companyId)`; `isFullyApproved(consortiumId)`.
- La plantilla vive en `packages/backend/src/templates/ute-1464.md` con placeholders. La IA solo completa campos y redacta el objeto; las cláusulas legales son fijas.

### `PdfService`
- `render(markdown): Buffer`, con una librería PDF que corra en Node sin Chromium (por ejemplo `pdf-lib` o `@react-pdf/renderer`). El render tiene que ser determinista para que el hash se pueda reproducir.

### `ConsortiumService`
- `createDraft`, `update` (solo en `DRAFT`), `compatibility(id)`: suma los bps de los socios con `isLocalJujuy` y attestation vigente, y compara con los requisitos del pliego.
- `prepareTx(id, action, actor)`: valida precondiciones (por ejemplo `create` exige contrato aprobado, attestations vigentes, cupo ≥ 3000, bps = 10000 y deadline futuro) y devuelve la tx sin firmar usando el `TxBuilder` de Mayko.
- `applyConfirmed(event)`: actualiza estado y miembros a partir del evento verificado.

### `PaymentService`
- `prepare(consortiumId, { reference, amount }, payerWallet)`, `applyConfirmed(event)`, `list(consortiumId)`.
- (P1, cascada) `prepareExpense(consortiumId, { payeeWallet, amount, reference }, actor)` (solo el representante), `applyExpenseConfirmed(event)`, `listExpenses(consortiumId)`.

### `MatchingService` (P1)
- `propose(tenderId): MatchProposal[]`: filtro duro → `AiService.proposeConsortia` → validación por código (Σbps = 10000, local ≥ 3000) → fallback greedy si no queda ninguna. Detalle en [arquitectura §3.6](arquitectura.md#36-matcheo-de-socios-p1).
- `AiService` suma `proposeConsortia(requirements, candidates)`. Los datos de las empresas van delimitados como dato, igual que el pliego.

### `YieldService` (P1)
- `estimate(consortiumId)`: `{ principal, apyBps, accrued, since, simulated: true }`. Solo lectura, no toca la cadena.

### `TxConfirmationService`
- `confirm({ signature, kind, entityId }, actor)`: es idempotente (si `tx_log.signature` ya existe, devuelve lo guardado). Llama a `ChainVerifier.verify(signature, kind)`, enruta el evento al service que corresponde y escribe `tx_log`.

### `FaucetService`
- `drip(wallet)`: 1 SOL de airdrop (o transferencia desde el payer) + 100.000 USDC de prueba (mint authority en `USDC_MINT_AUTHORITY_SECRET`). Límite: 3 por wallet por día.

### `VoiceService`
- `summary(consortiumId)`: genera un texto de unas 40 palabras con las obligaciones de cada socio → ElevenLabs TTS → Blob. Cache por `contractHash`.

### `AuditService`
- `log(actor, action, entity, entityId, data)` para cada mutación relevante: login, upload, approve, revoke, tx confirmada.

## 3. Clases de Mayko usadas por el backend (`packages/backend/src/chain/`)
- `TxBuilder`: `createConsortium(...)`, `signAndFund(...)`, etc. Devuelve instrucciones de Kit usando `packages/solana-client`.
- `ChainVerifier`: `verify(signature, kind): VerifiedEvent`.
- `ChainReader`: `getConsortium(pda)`, `getAttestation(pda)`, `getVaultBalance(pda)`.
- `ReconciliationService`: `reconcileConsortium(id)`, `reconcileCompany(id)`, `runAll()`.

Interfaz detallada en [checkeo de datos](../blockchain/checkeo-datos.md).

## 4. Tests
- Unitarios con Vitest para `HashingService`, `CryptoService`, `AuthService` (firma válida, inválida y nonce reusado) y las precondiciones de `ConsortiumService.prepareTx`.
- Integración de los handlers con una base Neon de branch o un Postgres local (docker) + `ChainVerifier` mockeado.
