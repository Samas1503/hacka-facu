# Consorcios

Plataforma para que empresas proveedoras de la minería armen consorcios y se presenten juntas a licitaciones, con la verificación de cada empresa y los fondos y cobros del consorcio custodiados on-chain en Solana.

## El problema

En el Triángulo del Litio, las empresas proveedoras necesitan asociarse en **UTEs** (Arts. 1463 a 1469 CCyCN) para alcanzar la escala técnica que piden las licitaciones mineras y la integración local exigida por la provincia (en Jujuy, ≥30% según el Decreto 290-DEyP/2024). Asociarse con alguien fuera del círculo de confianza es caro: los pliegos imponen responsabilidad solidaria, un PDF se adultera en minutos y un contrato en papel no impide que el representante retenga los cobros.

## Qué hace la plataforma

1. **Pasaporte:** cada empresa carga una vez su carpeta legal; el Verificador la revisa y emite una attestation on-chain con vencimiento y revocable. Los documentos quedan cifrados off-chain y on-chain solo se publican hashes.
2. **Armado del consorcio:** se cruzan las capacidades de las empresas contra el pliego, se valida la integración local y la IA completa la plantilla del contrato de la UTE, que cada socio aprueba.
3. **Firma y Fondo Común:** cada socio firma con su wallet y aporta al Fondo Común en USDC. Si alguien no firma o no aporta antes del plazo, todos recuperan lo suyo. El consorcio sellado tiene un QR verificable para la minera.
4. **Cobros:** cada pago de un certificado de obra se reparte al instante entre los socios según su participación, después de la comisión y la reserva para gastos comunes.

El vocabulario del dominio está en [`GLOSSARY.md`](./GLOSSARY.md).

## Arquitectura

```
apps/web/                 # web: Next.js (landing, dashboard, verificación pública); reenvía /api/* al backend
apps/backend/             # backend: API Hono con servicios, repos, chain, IA e integraciones
contracts/                # contratos: workspace Anchor (programs/consortium_builder)
packages/shared/          # schemas zod de la API, hashing y enums compartidos por web y backend
packages/db/              # schema Drizzle, migraciones, seed
packages/solana-client/   # cliente TS del programa generado con Codama
scripts/devnet/           # operación en Devnet y E2E
```

Detalle en [`docs/architecture`](./docs/architecture/README.md) y decisiones en [`docs/adr`](./docs/adr/).

## Setup local

Requisitos: Node 24+, pnpm 10 y, solo para el programa, Rust + Solana CLI + Anchor 1.2.

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env.local   # completar valores
cp apps/web/.env.example apps/web/.env.local
pnpm dev                                               # web en :3000, backend en :3001
```

| Comando | Qué hace |
|---|---|
| `pnpm dev` | levanta la web y el backend |
| `pnpm build` | compila la web |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | chequeos en todo el monorepo |
| `pnpm db:generate` / `db:migrate` / `db:seed` | Drizzle sobre Neon (ver `packages/db/README.md`) |
| `pnpm anchor:build` / `anchor:test` | compila y testea el programa en `contracts/` |
| `pnpm client:generate` | IDL → cliente TS (Codama) |
| `pnpm e2e:api` | E2E de la API contra Devnet |

`/api/health` muestra el estado de BD, Blob y RPC.
