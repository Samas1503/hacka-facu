## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues for Samas1503/hacka-facu via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Arquitectura

La app tiene tres pilares: **web**, **backend** y **contratos**. Por qué el backend es un paquete y no una app propia: `docs/adr/0001-backend-como-paquete.md`.

- **web** (`apps/web`): Next.js en Vercel. Los route handlers de `src/app/api` y `src/http` (withApi, cookies) son la única capa que conoce a la vez Next y el backend; la UI importa solo `@consorcios/shared`.
- **backend** (`packages/backend`): servicios, puertos, repos, chain, IA e integraciones. Sin dependencias de Next; marca sus módulos con `server-only`.
- **contratos** (`contracts/`): workspace Anchor con `programs/consortium_builder`. El cliente TS generado vive en `packages/solana-client` (`pnpm client:generate` lee `contracts/target/idl`).
- **Soporte:** `packages/shared` (schemas zod y tipos que comparten web y backend), `packages/db` (Drizzle), `scripts/devnet` (operación en devnet y E2E).

Convenciones de los paquetes:

- Se consumen como TypeScript fuente: cada paquete nuevo que importe la web va en `transpilePackages` de `apps/web/next.config.ts`.
- Dentro de un paquete, los imports internos son relativos; el alias `@/` existe solo en `apps/web`. Desde afuera se importa por subruta, por ejemplo `@consorcios/backend/services/company.service`.

Verificación: `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` (lo mismo que corre CI).

## Preferencias de trabajo

- Cuando haya que hacerle preguntas al usuario (rondas de grilling, decisiones de diseño), usar la herramienta interactiva de preguntas con opciones en lugar de listarlas en texto.
