# Arquitectura

Cómo está construida la plataforma. El vocabulario del dominio está en [`GLOSSARY.md`](../../GLOSSARY.md) y las decisiones con su porqué, en [`docs/adr/`](../adr/).

| Parte | Documentos |
|---|---|
| Backend | [Arquitectura y API](backend/arquitectura.md) · [Clases](backend/clases.md) · [Seguridad](backend/seguridad.md) · [Base de datos](backend/base-de-datos.md) |
| Contratos | [Programa Anchor](blockchain/contratos.md) · [Pruebas](blockchain/pruebas-devnet.md) · [Devnet](blockchain/devnet.md) · [Reconciliación con la BD](blockchain/checkeo-datos.md) |
| Web | [Landing y verificación pública](frontend/landing.md) · [Dashboard](frontend/dashboard.md) |

## Stack

| Capa | Tecnología |
|---|---|
| Web (landing + dashboard) | Next.js (App Router), TypeScript, Tailwind + shadcn/ui |
| Backend (API) | Hono sobre Node.js, TypeScript, validación con zod |
| Wallet / cliente Solana | `@solana/kit` + `@solana/kit-plugin-wallet` + `@solana/react`, transacciones v1 con fallback a v0 si la wallet no soporta v1 |
| Programa | Anchor 1.2.x (Rust), Solana CLI 4.1.x |
| Cliente del programa | Codama (IDL de Anchor → cliente TS para Kit) en `packages/solana-client` |
| Tests on-chain | LiteSVM (unitarios) + Surfpool (integración, time-travel) + Devnet (E2E) |
| Base de datos | Neon Postgres + Drizzle ORM (`@neondatabase/serverless`) |
| Archivos | Vercel Private Blob: documentos y contratos cifrados con AES-256-GCM antes de subir |
| IA | Vercel AI SDK con proveedor configurable por env; salida validada con zod |
| Integraciones | Firecrawl (Pliegos por URL), ElevenLabs (resumen de voz), ambas con fallback |

## Estructura del repo

```
apps/web/                 # Next.js: landing, dashboard, /verify/[pda]; reenvía /api/* al backend
apps/backend/             # Hono: routes, servicios, repos, chain, IA, integraciones
packages/shared/          # schemas zod de la API, hashing, enums: lo comparten web y backend
packages/db/              # schema Drizzle, migraciones, seed
packages/solana-client/   # cliente Codama + PDAs + constantes
contracts/                # workspace Anchor (programs/consortium_builder + tests LiteSVM)
scripts/devnet/           # mint USDC de prueba, init config, wallets, E2E
```

## Interfaces entre partes

| Interfaz | Consumidores | Dónde |
|---|---|---|
| IDL + cliente TS del programa | backend, web | `packages/solana-client` (`getXInstruction`, `findXPda`, decoders) |
| API REST + schemas zod | web | `packages/shared/src/api/*.ts` + [API](backend/arquitectura.md#4-api-rest) |
| Schema de BD | backend (servicios y reconciliación) | `packages/db/src/schema.ts` |
| Cálculo de `root_hash` y `contract_hash` | backend, web (verificación pública) | `packages/shared/src/hashing.ts` ([seguridad §5](backend/seguridad.md#5-hashing-y-commitments)) |
| `ChainVerifier` / `ReconciliationService` | servicios del backend | `apps/backend/src/chain/` ([reconciliación](blockchain/checkeo-datos.md)) |

**Flujo de transacciones:** el backend arma la instrucción con el cliente del programa → la web la firma con la wallet y la envía → la web manda la `signature` a `POST /api/tx/confirm` → `ChainVerifier` verifica en el RPC → el backend actualiza Neon. La BD nunca cambia de estado on-chain sin una tx verificada ([ADR 0003](../adr/0003-la-cadena-es-la-fuente-de-verdad.md)).

Excepción: `attest_company` y `revoke_attestation` las firma el backend con la keypair del Verificador.

## Deploy

- **Vercel, dos proyectos:** `consorcio` (root `apps/web`, Next.js) y `consorcio-api` (root `apps/backend`, Hono). Install `pnpm install` en la raíz del monorepo. La web necesita `BACKEND_URL` en el build, porque Next resuelve los rewrites al compilar.
- **Neon:** desde el Vercel Marketplace, que inyecta `DATABASE_URL` (pooled) y `DATABASE_URL_UNPOOLED` en el proyecto del backend. Rama `main` para producción y `dev` para local.
- **Migraciones:** `pnpm db:migrate`, manual o en un GitHub Action antes del deploy. Nunca en el build de Vercel.
- **Blob:** store privado conectado al proyecto del backend.
- **Programa:** se despliega a Devnet con Anchor desde `contracts/` ([devnet](blockchain/devnet.md)). `NEXT_PUBLIC_PROGRAM_ID`, `NEXT_PUBLIC_USDC_MINT` y `NEXT_PUBLIC_SOLANA_RPC_URL` van en las env de ambos proyectos.
- **Cron:** la reconciliación diaria llama a `/api/cron/reconcile` con `CRON_SECRET`.
- Variables completas: `apps/backend/.env.example`, `apps/web/.env.example` y [seguridad §7](backend/seguridad.md#7-variables-de-entorno).
