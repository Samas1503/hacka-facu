## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for Samas1503/hacka-facu via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Arquitectura

La app tiene tres pilares: **web**, **backend** y **contratos**. Detalle en `docs/architecture/`; por qué el backend es una app propia, en `docs/adr/0006-backend-como-app-propia.md`.

- **web** (`apps/web`): Next.js en Vercel. No contiene API: reenvía `/api/*` a `BACKEND_URL` con un rewrite (se resuelve en el build). Importa solo `@consorcios/shared` de los paquetes internos.
- **backend** (`apps/backend`): Hono en Vercel. Cada endpoint es un `src/routes/**/route.ts` con la firma `(req, { params })` envuelto en `withApi`; al agregar uno, registrarlo en `src/app.ts`.
- **contratos** (`contracts/`): workspace Anchor con `programs/consortium_builder`. El cliente TS generado vive en `packages/solana-client` (`pnpm client:generate` lee `contracts/target/idl`).
- **Soporte:** `packages/shared` (schemas zod y tipos que comparten web y backend), `packages/db` (Drizzle), `scripts/devnet` (operación en devnet y E2E).

Convenciones de los paquetes:

- Se consumen como TypeScript fuente: si la web importa un paquete nuevo, va en `transpilePackages` de `apps/web/next.config.ts`.
- Dentro de una app o paquete, los imports internos son relativos; el alias `@/` existe solo en `apps/web`.
- El código está en inglés (`Consortium`, `Company`, `Tender`); la UI y la documentación usan los términos de `GLOSSARY.md`.

Verificación: `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` (lo mismo que corre CI).

## Preferencias de trabajo

- Cuando haya que hacerle preguntas al usuario (rondas de grilling, decisiones de diseño), usar la herramienta interactiva de preguntas con opciones en lugar de listarlas en texto.
