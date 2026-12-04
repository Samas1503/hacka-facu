# Frontend — Dashboard

Responsable: **Mauri**. Rutas en `src/app/(dashboard)/` (requieren sesión). Consume la API de Samas (schemas en `packages/shared/src/api`) y el cliente Solana de Mayko (`packages/solana-client`) solo para leer cuentas. Las transacciones siempre llegan armadas desde la API.

## 1. Infra del front
- **Wallet:** `@solana/kit-plugin-wallet` (Wallet Standard: Phantom, Solflare, Backpack) + `@solana/react` (`ClientProvider`, hooks). No usar `@solana/wallet-adapter-*`.
- **Transacciones:** recibir `UnsignedTx` (base64) de la API → la wallet firma y envía → `POST /api/tx/confirm`. Si la wallet no soporta v1 (`supportedTransactionVersions.has(1)`), pedir a la API `?version=0`.
- **Hook `useTxFlow(action)`**: maneja los estados `preparing → awaiting-signature → sending → confirming → done | error`, con un toast que tiene el link a Solscan y mensajes de error legibles (mapea los códigos de error del programa a textos en español).
- **Datos:** TanStack Query sobre `fetch` tipado con los schemas zod compartidos. Mientras la API no esté lista, mocks desde `packages/shared/src/mocks` (MSW o adapter de fixtures con `NEXT_PUBLIC_USE_MOCKS=1`).
- **Modo demo** (`NEXT_PUBLIC_DEMO_MODE=1`, solo Devnet): **selector de rol** en el header (PyME 1 / PyME 2 / PyME 3 / Minera / Attester) que usa 5 *burner wallets* de Devnet y firma sin extensión, para que la demo de 2 minutos sea fluida. Las keypairs las genera `scripts/devnet/fund-wallets.ts` (Mayko), son las mismas que usa `pnpm db:seed` (Samas) para las empresas, la minera y el attester, y se cargan en `NEXT_PUBLIC_DEMO_WALLETS` (**solo Devnet, fondos de prueba; nunca en mainnet**). El login SIWS se hace automático con la burner. La extensión real sigue disponible.
- Layout: sidebar (Inicio, Mi Pasaporte, Directorio, Licitaciones, Consorcios, Cobros, Attester si corresponde), header con wallet, rol demo, `DemoBanner` y faucet.

## 2. Pantallas

### 2.1 Login / conexión — P0
Conectar wallet → firmar el mensaje SIWS (`GET /auth/nonce` → `signMessage` → `POST /auth/verify`) → redirigir a Inicio o a Onboarding si no tiene empresa.

### 2.2 Inicio — P0
Resumen: estado del pasaporte, consorcios activos con su estado y deadline, acciones pendientes ("firmá y fondeá el consorcio X antes de…", "tu ART vence en 5 días").

### 2.3 Onboarding de empresa — P0
Wizard en 3 pasos: (1) datos: razón social, CUIT con validación de dígito, rubro, "inscripta en el Registro de Proveedores Locales (Dec. 290/24)" y (P1, para el matcheo) **capacidades**: flota (camiones, máquinas), certificaciones, años de experiencia y servicios → `POST /companies`; (2) subir documentos por tipo (AFIP libre deuda, ART, Registro 290, ISO, estatuto) con fecha de emisión y vencimiento, PDF ≤ 4 MB, barra de progreso y **checkbox de consentimiento Ley 25.326** → `POST /companies/:id/documents`; (3) enviado a verificación.

### 2.4 Mi Pasaporte — P0
`StatusBadge` (Pendiente / Verificado por Plataforma / Vencido / Revocado), lista de documentos con vigencia (semáforo), attestation on-chain (PDA, `root_hash` como `HashChip`, vencimiento, link a Solscan), botón "actualizar documento" (vuelve a revisión).

### 2.5 Directorio de PyMEs — P0
Grilla con filtros (verificadas, local Jujuy, rubro, búsqueda). Cada tarjeta muestra nombre, rubro, badges y "verificar en 1 clic" (abre un drawer con las vigencias y la attestation on-chain). Botón "invitar a una sala".

### 2.6 Panel Attester — P0 (solo rol attester)
Cola de empresas pendientes → detalle con documentos (visor PDF descargado vía API) → checklist (CUIT, libre deuda vigente, ART vigente, Reg. 290 si es local) → **Aprobar** (`POST /attester/companies/:id/approve`; la UI muestra el progreso de la tx on-chain) / **Rechazar** con motivo / **Revocar** empresas verificadas. P1: lista de reconciliaciones con discrepancias.

### 2.7 Licitaciones — P0
Lista + "Cargar pliego": pegar URL (Firecrawl) o subir PDF → spinner "la IA está leyendo el pliego" → tarjeta de requisitos extraídos (editables antes de guardar): minera, deadline, cupo local requerido, flota, certificaciones, experiencia, % de garantía y monto estimado.

### 2.8 Sala de Armado — P0 (pantalla estrella)
Layout en 3 columnas:
- **Socios:** agregar empresas del directorio, sliders/inputs de % (deben sumar 100%), aporte al Fondo Común por socio, representante (Art. 1465), deadline de firma, número de póliza de la Garantía de Oferta (dato) y (P1) **% de reserva para gastos comunes** (0–30%; **por defecto 0%** hasta que la cascada esté desplegada en Devnet, después 10% sugerido) con su **lista de destinatarios permitidos** (hasta 4 wallets con etiqueta: subcontratista, impuestos...), obligatoria si la reserva es > 0. La UI aclara que el representante solo va a poder pagar a esas wallets.
- **Compatibilidad** (live, `GET /consortia/:id/compatibility`): medidor de **cupo local** con línea en 30%, checklist de requisitos del pliego ✓/✗, alertas (attestation vencida antes del deadline, socio no verificado).
- **Contrato:** "Generar contrato con IA" → vista del contrato (markdown/PDF) con las secciones fijas marcadas como "plantilla legal" y las completadas por IA resaltadas · diff entre versiones (P1) · **aprobaciones** por socio · disclaimer "requiere revisión legal; la firma con wallet no es firma digital" · reproductor del **resumen de voz** (ElevenLabs, unos 7 s, P1).
- CTA final **"Crear consorcio en Solana"** (habilitado solo con contrato aprobado por todos, cupo ≥ 30%, bps = 100% y todas las attestations vigentes) → `useTxFlow('create')`.

### 2.9 Firma y Fondeo (detalle del consorcio) — P0
- Header: nombre, estado (`StatusBadge` con la máquina de estados visible: Open → Sealed → Awarded/Lost → Closed), **cuenta regresiva** al deadline.
- Tabla de socios: %, aporte, ✓ firmó y depositó, tx.
- Acciones según rol y estado: **Firmar y depositar** (`sign-fund`), **Retirarme** (`withdraw`, P1), **Reembolsar a todos** (`refund`, visible si venció), **Marcar adjudicado / no adjudicado** (`outcome`, solo representante), **Liberar fondo** (`release`).
- Al llegar a `Sealed`: animación y **QR** del certificado (`/verify/<pda>`) descargable.
- Timeline de eventos on-chain con links a Solscan.
- (P1) **Rendimiento estimado** del Fondo Común (`GET /consortia/:id/yield`): monto acumulado que sube en vivo y el APY, con la etiqueta **"Simulado — en producción: protocolo auditado"**. Visible desde `Sealed`.

### 2.10 Cobros — P0
- Rol **Minera (demo)**: formulario "Pagar certificado de obra" (consorcio adjudicado, n.º de certificado, monto en USDC-test) con la etiqueta **"Liquidación simulada — en producción: transferencia bancaria + rampa regulada"** → `useTxFlow('distribute')`.
- Rol socio: historial de cobros del consorcio con el reparto por socio (barras 45/35/20), fee y link a la tx. Animación del split "en 1 segundo" para la demo.
- (P1, cascada) La animación muestra los tres escalones: **fee → reserva para gastos comunes → socios**. Pestaña "Reserva": saldo del reserve vault y lista de gastos pagados (`ExpensePaid`). El representante tiene un botón **"Pagar gasto común"** (payee elegido de la lista de destinatarios permitidos, monto, referencia) → `useTxFlow('expense')`.

### 2.11 Faucet Devnet — P0
Botón en el header: "Cargar SOL + USDC de prueba" → `POST /devnet/faucet`. Muestra los saldos actuales de la wallet.

### 2.12 Matcheo de socios — P1
Desde el detalle de una licitación: botón **"Buscar socios"** → `POST /tenders/:id/matches` → spinner "la IA está armando consorcios posibles" → 2–3 tarjetas de propuesta. Cada tarjeta tiene:
- Las empresas con sus badges (verificada, local Jujuy, rubro) y el % sugerido.
- El medidor de cupo local (≥30%) y un checklist de requisitos del pliego cubiertos ✓/✗.
- Una explicación corta de la IA ("A aporta la flota, B es local y cubre logística, C tiene la ISO 9001").
- CTA **"Armar esta UTE"** → crea el borrador (`POST /consortia` precargado) y lleva a la Sala de Armado.

Si la IA falla, se muestra la propuesta del fallback determinístico con la etiqueta "sugerencia automática".

## 3. Estados y errores
- Skeletons al cargar, estados vacíos con CTA y errores con acción de reintento.
- Traducción de los errores del programa: `InsufficientLocalShare` → "El cupo local es menor al 30% exigido por el Decreto 290/24", `DeadlinePassed`, `AttestationExpired`, etc.
- Ninguna acción on-chain sin modal de confirmación que muestre la red (Devnet), el monto y qué hace.

## 4. Criterios de aceptación
- [ ] El guion de demo completo (0:25–2:00) se puede ejecutar desde la UI con el selector de rol sin cambiar de extensión.
- [ ] Todas las pantallas P0 consumen la API real (sin mocks) en el deploy de Vercel.
- [ ] Toda tx muestra su estado y el link a Solscan; los errores del programa se muestran en español.
- [ ] La Sala de Armado bloquea la creación si no se cumplen las precondiciones.
- [ ] Mobile usable para las pantallas de consulta (pasaporte, directorio, verificación).
