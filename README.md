# hacka-facu — Consorcios Mineros B2B sobre Solana

Proyecto desarrollado para la **Dev3pack Global Hackathon (27–29 Noviembre 2026)** — *Build Station Jujuy Dev & Superteam Argentina*.

## 🎯 El Problema: La Paradoja del Papeleo en Consorcios Mineros (UTEs)

En el Triángulo del Litio (Jujuy, Salta y Catamarca), las PyMEs proveedoras necesitan asociarse en **Uniones Transitorias (UTEs, Arts. 1463–1469 CCyCN)** para alcanzar la escala técnica de las licitaciones mineras y cumplir cupos regulatorios como el **≥30% de integración local (Decreto Acuerdo N° 290-DEyP/2024 de Jujuy)**.

Hoy, ante el miedo a la **responsabilidad solidaria** exigida en los pliegos y a quién administra los cobros, las empresas intentan tapar la desconfianza **sumando más capas de papeleo legal**. Sin embargo, **más papeles no generan más confianza**:
- Un PDF se adultera en minutos.
- Un contrato en papel no impide técnicamente que el socio administrador retenga pagos durante 60–90 días (solo habilita un juicio comercial de años).
- La acumulación de burocracia defensiva vuelve el proceso tan tedioso que las PyMEs pierden la ventana de 15–30 días de la licitación.

## ⚡ La Solución en Solana

Reemplazamos semanas de burocracia defensiva por **confianza programable**:
1. **Pasaporte PyME Verificable (KYB):** Legajos sensibles cifrados off-chain + *Attestations* (`SHA-256`) en Solana para auditar vigencia legal entre pares en 1 clic sin exponer secretos comerciales.
2. **Sala de Armado + Agente IA Legal:** Cruza las capacidades de las PyMEs contra el pliego, valida el cupo local ≥30% y redacta el Contrato Constitutivo de UTE (Art. 1464 CCyCN).
3. **Firma Multiparte & Escrow Todo-o-Nada en USDC:** Custodia neutral del Fondo Común Operativo / Caución con reembolso automático si algún socio no completa su firma antes del cierre, emitiendo un **Certificado QR Auditable** para la operadora minera.
4. **Trazabilidad & Liquidación Atómica (`< 1s`):** División instantánea y sin intermediarios de cada cobro entrante según el porcentaje exacto de cada PyME.

## 📄 Documentación

- [**Dossier Estratégico & Arquitectura (PDF)**](./docs/hackathon/PROPUESTA_HACKATHON_CONSORCIOS_MINEROS_SOLANA.pdf)

## 🛠️ Setup local

Requisitos: Node 22+, pnpm 10, Rust + Solana CLI + Anchor 1.2 (solo para el programa).

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local   # completar valores
pnpm dev                                       # http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `pnpm dev` / `pnpm build` | levanta / compila la app web |
| `pnpm typecheck` / `pnpm test` | chequea tipos / corre tests en todo el monorepo |
| `pnpm db:generate` / `db:migrate` / `db:seed` | Drizzle sobre Neon (rama **dev**; ver `packages/db/README.md`) |
| `pnpm anchor:build` / `anchor:test` | programa `consortium_builder` |
| `pnpm client:generate` | IDL → cliente TS (Codama) |

Estructura:

```
apps/web/                 # web: Next.js → Vercel (landing, dashboard, route handlers de la API)
packages/backend/         # backend: servicios, repos, chain, IA e integraciones
packages/shared/          # schemas zod y tipos compartidos web/backend
packages/db/              # schema Drizzle, migraciones, seed
packages/solana-client/   # cliente Codama + PDAs
contracts/                # contratos: workspace Anchor (programs/consortium_builder)
scripts/devnet/           # mint USDC test, wallets demo, E2E
docs/specs/               # specs por área
```

`/api/health` muestra el estado de BD, Blob y RPC.
