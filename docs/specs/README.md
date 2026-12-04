# Specs de implementación — Consorcios Mineros B2B sobre Solana

Plan de implementación del MVP de la [propuesta](../hackathon/PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf), con las decisiones del debate de vacíos (`brain/wiki/synthesis/vacios-priorizados.md`).

| Área | Responsable | Specs |
|---|---|---|
| Frontend | **Mauri** (@RiosMauricio) | [Landing](frontend/landing.md) · [Dashboard](frontend/dashboard.md) |
| Backend + DB | **Samas** (@Samas1503) | [Arquitectura](backend/arquitectura.md) · [Clases](backend/clases.md) · [Seguridad](backend/seguridad.md) · [Base de datos](backend/base-de-datos.md) |
| Blockchain | **Mayko** (@Mayko2003) | [Contratos](blockchain/contratos.md) · [Pruebas en Devnet](blockchain/pruebas-devnet.md) · [Checkeo de datos con la BD](blockchain/checkeo-datos.md) |

Prioridades: **P0** = imprescindible para la demo · **P1** = si sobra tiempo · **P2** = roadmap (solo se menciona en el pitch).

---

## 1. Decisiones de alcance (vienen del debate)

1. **El MVP cubre las dos fases**, pero se presenta con honestidad:
   - Fase 1 (real en Devnet): Pasaporte KYB → Sala de Armado con IA → firma y fondeo del **Fondo Común** en escrow → QR.
   - Fase 2 (**liquidación simulada**): una wallet "Minera Devnet" paga un certificado de obra en USDC de prueba y el programa lo reparte. La UI lo etiqueta como *simulado*. En producción esto requiere un partner PSAV y liquidación neta, que queda como roadmap.
2. **Garantía de Oferta ≠ Fondo Común.** El vault custodia el Fondo Común Operativo (Art. 1464 inc. f) y los aportes entre socios. La Garantía de Oferta sigue siendo una póliza o aval a favor de la minera, que se registra como dato (número de póliza) pero no se custodia.
3. **Emisor explícito de las attestations.** La plataforma actúa como `attester` en el MVP y la UI muestra "Verificado por: Plataforma (hackathon)". Las attestations tienen vencimiento y revocación. Usar el Solana Attestation Service queda como P2.
4. **El cupo ≥30% se valida on-chain** leyendo las attestations. En el pitch se presenta como *auditabilidad*, no como "cumplimiento del Decreto 290".
5. **No se publican el CUIT ni la razón social on-chain**: solo pubkeys, commitments y hashes con salt.
6. **Yield simulado (P1).** No entra al programa ni mueve fondos: el backend calcula un rendimiento *estimado* sobre el Fondo Común inmovilizado (`fund_total × SIMULATED_APY × días / 365`) y la UI lo muestra con la etiqueta **"Simulado — en producción: protocolo auditado (ej. Kamino)"**. El yield real y el spread de ingresos quedan como roadmap.
7. **Contrato IA = plantilla + campos.** La IA completa una plantilla del Art. 1464, cada socio aprueba y recién ahí se calcula el hash. Disclaimer visible.
8. **Firma con wallet = conformidad + mandato financiero**, no firma digital (Ley 25.506). La UI lo dice explícitamente.
9. **Datos sintéticos** en la demo, con un banner que lo indique.
10. **Cobro en cascada (P1).** Cada cobro se reparte en tres escalones: fee de la plataforma → **reserva para gastos comunes** (`reserve_bps`, va a un `reserve_vault` separado) → el resto a los socios por bps. El representante paga los gastos desde la reserva con `pay_expense`, que deja el gasto auditable on-chain. Con `reserve_bps = 0` el programa se comporta igual que el P0, así que no bloquea la demo. Ver [contratos §4](blockchain/contratos.md#4-instrucciones).
11. **Matcheo de empresas (P1).** A partir de un pliego cargado, el sistema propone 2–3 consorcios posibles con empresas del directorio: un filtro duro por código (verificadas, attestation vigente, aportan algo al pliego) y después la IA arma las combinaciones, sugiere los % (con ≥30% local) y explica por qué. "Armar esta UTE" crea el borrador en la Sala de Armado. Ver [dashboard §2.12](frontend/dashboard.md#212-matcheo-de-socios--p1) y [arquitectura §3.6](backend/arquitectura.md#36-matcheo-de-socios-p1).

## 2. Stack

| Capa | Tecnología |
|---|---|
| App web (landing + dashboard + API) | Next.js (App Router, versión estable actual), TypeScript, Tailwind + shadcn/ui |
| Wallet / cliente Solana | `@solana/kit` + `@solana/kit-plugin-wallet` + `@solana/react`, transacciones v1 con fallback a v0 si la wallet no soporta v1 |
| Programa | Anchor 1.2.x (Rust), Solana CLI 4.1.x |
| Cliente del programa | Codama (IDL de Anchor → cliente TS para Kit) en `packages/solana-client` |
| Tests on-chain | LiteSVM (unitarios) + Surfpool (integración, time-travel) + Devnet (E2E) |
| Base de datos | **Neon** Postgres + Drizzle ORM (`@neondatabase/serverless`) |
| Archivos | **Vercel Private Blob**: legajos y contratos cifrados con AES-256-GCM antes de subir |
| IA | Vercel AI SDK con proveedor configurable por env; salida validada con zod |
| Integraciones sponsor | Firecrawl (pliegos por URL), ElevenLabs (resumen de voz), ambas con fallback |
| Deploy | **Vercel** (proyecto con root `apps/web`) + Neon (integración del Marketplace de Vercel) |

## 3. Estructura del repo (monorepo pnpm)

```
hacka-facu/
├─ apps/web/                      # Next.js → Vercel (web)
│  ├─ src/app/(landing)/          # Mauri
│  ├─ src/app/verify/[pda]/       # Mauri (página pública QR)
│  ├─ src/app/(dashboard)/        # Mauri
│  ├─ src/app/api/                # Samas (route handlers, capa HTTP fina)
│  ├─ src/http/                   # Samas (withApi, cookies: adaptador Next)
│  └─ src/components/ src/hooks/  # Mauri
├─ packages/backend/              # Samas (services, repos, integraciones, IA)
│  └─ src/chain/                  # Mayko (verificación on-chain + reconciliación)
├─ packages/shared/               # Samas (schemas zod + tipos compartidos front/back)
├─ packages/db/                   # Samas (schema Drizzle, migraciones, seed)
├─ packages/solana-client/        # Mayko (cliente Codama + PDAs + constantes)
├─ contracts/                     # Mayko (workspace Anchor)
│  └─ programs/consortium_builder/  # programa + tests LiteSVM
├─ scripts/devnet/                # Mayko (mint USDC test, init config, E2E)
└─ docs/specs/                    # estas specs
```

## 4. Contratos entre equipos (interfaces que no se rompen)

| Interfaz | Dueño | Consumidores | Dónde |
|---|---|---|---|
| IDL + cliente TS del programa | Mayko | Samas, Mauri | `packages/solana-client` (`getXInstruction`, `findXPda`, decoders) |
| API REST + schemas zod | Samas | Mauri | `packages/shared/src/api/*.ts` + [arquitectura §4](backend/arquitectura.md#4-api-rest) |
| Schema de BD | Samas | Mayko (reconciliación) | `packages/db/src/schema.ts` |
| Cálculo de `root_hash` y `contract_hash` | Samas | Mayko | `packages/shared/src/hashing.ts` ([seguridad §5](backend/seguridad.md#5-hashing-y-commitments)) |
| `ChainVerifier` / `ReconciliationService` | Mayko | Samas | `packages/backend/src/chain/` ([checkeo](blockchain/checkeo-datos.md)) |

**Flujo de transacciones:** el backend arma la instrucción con el cliente de Mayko → el front la firma con la wallet y la envía → el front manda la `signature` a `POST /api/tx/confirm` → `ChainVerifier` verifica en el RPC → el backend actualiza Neon. **La BD nunca cambia de estado on-chain sin una tx verificada.**

Excepción: `attest_company` y `revoke_attestation` las firma el backend con la keypair del attester (solo Devnet).

## 5. Orden de trabajo y dependencias

```
Hito 0 (bloqueante): scaffold monorepo + Vercel + Neon (Samas) · Anchor workspace + program ID (Mayko) · design system (Mauri)
Hito 1: schema BD + auth SIWS (Samas) · Config + attestations (Mayko) · landing + login/onboarding (Mauri)
Hito 2: documentos + attestations API (Samas) · create_consortium + sign_and_fund (Mayko) · pasaporte + directorio + attester (Mauri)
Hito 3: licitaciones + IA + consorcios API (Samas) · refund/outcome/distribute + Codama + deploy Devnet (Mayko) · sala de armado + firma (Mauri)
Hito 4: pagos + faucet (Samas) · checkeo de datos (Mayko) · cobros + /verify (Mauri)
Hito 4b (P1, si el núcleo funciona): matcheo + yield simulado (Samas + Mauri) · cascada: reserve_vault + pay_expense (Mayko)
Hito 5: E2E en Devnet con el guion de demo · deploy en Vercel · ensayo del pitch (todos)
```

Mientras el programa no esté en Devnet, el front trabaja contra mocks de la API (MSW o fixtures en `packages/shared/src/mocks`) y el backend contra el cliente generado + Surfpool local.

## 6. Deploy

- **Vercel:** un solo proyecto, Root Directory `apps/web`, framework Next.js, install `pnpm install` en la raíz del monorepo. Hay previews por PR.
- **Neon:** se instala desde el Vercel Marketplace, que inyecta `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED`. Rama `main` para producción y, opcionalmente, ramas de Neon por preview.
- **Migraciones:** `pnpm db:migrate`, que se corre manualmente o en un GitHub Action antes del deploy. Nunca en el build de Vercel.
- **Blob:** se crea un store **privado** conectado al proyecto. El SDK usa OIDC, así que no hace falta un token estático.
- **Programa:** lo despliega Mayko a Devnet desde su máquina. `NEXT_PUBLIC_PROGRAM_ID`, `NEXT_PUBLIC_USDC_MINT` y `NEXT_PUBLIC_SOLANA_RPC_URL` van en las env de Vercel.
- **Cron:** `vercel.json` llama a `/api/cron/reconcile`. En el plan Hobby solo corre una vez por día; la verificación principal ocurre en cada `tx/confirm`.
- Variables completas: [seguridad §7](backend/seguridad.md#7-variables-de-entorno).

## 7. Fuera de alcance (roadmap del pitch)

Rampa fiat (CVU→USDC vía PSAV) y liquidación fiscal neta · firma digital Ley 25.506 / inscripción en el Registro Público · Solana Attestation Service y emisores externos (cámaras, escribanos) · validación automática contra fuentes oficiales (QR de AFIP/SRT) · passkeys / embedded wallets · fee sponsorship con Kora · adendas M-de-N · yield real (el MVP lo simula) y spread de ingresos sobre yield · otras figuras (Consorcio de Cooperación, ACE).
