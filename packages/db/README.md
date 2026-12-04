# `@consorcios/db`

Schema Drizzle, migraciones, repositorios tipados y seed de demo para Neon Postgres.

## Variables de entorno

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión pooled (runtime / seed / queries) |
| `DATABASE_URL_UNPOOLED` | Sin pooler — **obligatoria** para migraciones |
| `CUIT_PEPPER` | Pepper de `cuit_commitment` (obligatorio para el seed) |

En local, copiá las URLs de la rama **dev** de Neon:

```bash
# desde la raíz del monorepo
cp ~/.config/hacka-facu/db-dev-pooled.url /tmp/pooled.url
cp ~/.config/hacka-facu/db-dev-unpooled.url /tmp/unpooled.url
# armá packages/db/.env (gitignored) con DATABASE_URL, DATABASE_URL_UNPOOLED y CUIT_PEPPER
```

**Nunca** uses la rama `main`/producción ni commitees el `.env`.

## Comandos

Desde la raíz del monorepo:

```bash
# Generar SQL a partir del schema (commitear packages/db/migrations/)
pnpm db:generate

# Aplicar migraciones a Neon dev
DATABASE_URL_UNPOOLED="$(cat ~/.config/hacka-facu/db-dev-unpooled.url)" pnpm db:migrate

# Seed idempotente (11 empresas PENDING_VERIFICATION, 1 minera, 1 attester, 1 pliego)
DATABASE_URL="$(cat ~/.config/hacka-facu/db-dev-pooled.url)" \
  CUIT_PEPPER=… pnpm db:seed
```

O desde este paquete: `pnpm generate` / `pnpm migrate` / `pnpm seed`.

## Estructura

```
src/
  schema.ts     # tablas, enums PG, relations
  enums.ts      # fuente única de enums de dominio
  repos/        # acceso a datos tipado (export @consorcios/db/repos)
  seed.ts       # demo idempotente
  hashing.ts    # cuitCommitment (sha256(pepper ‖ cuit))
  cuit.ts       # dígito verificador módulo 11
migrations/     # SQL generado por drizzle-kit (commiteado)
```

## Repos

```ts
import { getDb } from "@consorcios/db";
import { companiesRepo } from "@consorcios/db/repos";

const db = getDb();
const company = await companiesRepo(db).findByCuit("30712345001");
```

Las funciones reciben la instancia de `db` (o una transacción) para tests y txs.

## Tests (PGlite)

Los tests de integración usan `@electric-sql/pglite` en memoria y aplican las migraciones generadas — no dependen de la red:

```bash
pnpm --filter @consorcios/db test
```

Si PGlite no soporta algún feature del schema, el test lo documenta y cae a Neon dev solo para ese caso.
