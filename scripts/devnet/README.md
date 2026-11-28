# Scripts Devnet — UTE Consorcios

Tooling TypeScript para preparar y demostrar el programa `consortium_builder` en **Solana Devnet**.

> **Alcance:** estos scripts no deployan el programa. Asumen que `E3eDnAHVa67Wr3YKR5tz875VGrt1ZdHmnrr1pEXjfFwj` ya está deployado en Devnet. Nunca imprimen claves privadas: solo pubkeys, PDAs, signatures y links de Solscan.

## Requisitos

Desde la raíz del monorepo:

```bash
pnpm install
```

Los scripts se ejecutan con `tsx` y `@solana/kit`, sin `solana-web3.js` legacy.

```bash
cd scripts/devnet
pnpm self-test      # offline: PDAs, serialización, keypairs, split
pnpm typecheck
```

## Seguridad y confirmaciones

Todos los scripts que envían transacciones:

1. construyen y firman la transacción;
2. la simulan con `sigVerify: true` antes de enviarla;
3. muestran cluster, RPC (host redacted), fee payer, firmantes, instrucciones y montos;
4. esperan confirmación interactiva (`[y/N]`) salvo que se pase `--yes`;
5. si `DRY_RUN=1`, se detienen después de simular y **no envían**;
6. usan fallback RPC ante errores de transporte/rate-limit si está configurado;
7. están hardcodeados a Devnet y rechazan `SOLANA_CLUSTER` distinto o URLs que parezcan mainnet.

Los airdrops no pueden simularse (el RPC `requestAirdrop` ejecuta la operación directamente), por eso `fund-wallets.ts` muestra wallet, balance actual y objetivo, y pide confirmación antes de cada airdrop.

### Limitación importante de `DRY_RUN=1` en `e2e-demo`

Solana RPC no permite simular una secuencia con overrides de estado. En dry-run las transacciones no se envían, así que una simulación posterior puede fallar porque la anterior no creó/modificó sus cuentas en la cadena real. `e2e-demo` registra esos errores y continúa para validar que las instrucciones se arman y serializan, pero un dry-run exitoso **no equivale** a una corrida completa. Para validación real hay que ejecutar en Devnet.

## Variables de entorno

### RPC

| Variable | Default | Uso |
|---|---:|---|
| `SOLANA_RPC_URL` | `https://api.devnet.solana.com` | RPC primario de Devnet |
| `SOLANA_RPC_URL_FALLBACK` | — | RPC secundario si el primario rate-limita o falla transporte |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | — | fallback de compatibilidad para `SOLANA_RPC_URL` |
| `SOLANA_CLUSTER` | `devnet` | debe ser exactamente `devnet` |

Si aparece `429`, timeout, `ECONNRESET` u otro error transitorio, el output sugiere configurar las dos URLs.

### Keypairs

| Variable | Default | Uso |
|---|---|---|
| `DEPLOYER_KEYPAIR` | `~/.config/solana/hacka-deployer.json` si existe; si no `~/.config/solana/id.json` | payer/admin en scripts operativos |
| `ATTESTER_KEYPAIR` | `~/.config/solana/hacka-attester.json` | solo se usa en `init-config.ts` para derivar pubkey si existe |
| `ATTESTER_PUBKEY` | — | pubkey del backend attester para `init-config.ts` |
| `USDC_MINT_AUTHORITY_KEYPAIR` | `~/.config/solana/hacka-usdc-mint-authority.json` | authority para mintear USDC-test |
| `USDC_MINT_AUTHORITY_SECRET` | — | secreto base58 o JSON de 64 bytes; tiene prioridad sobre el archivo |
| `USDC_MINT_KEYPAIR` | `scripts/devnet/out/usdc-mint-keypair.json` | address fija/reutilizable del mint de prueba |
| `TREASURY_OWNER` | deployer/admin | owner de la ATA treasury en `init-config.ts` |

Las keypairs se leen como array JSON de 64 bytes (formato Solana CLI). `USDC_MINT_AUTHORITY_SECRET` acepta array JSON o base58. Los errores nunca incluyen el secreto.

### Mint y wallets demo

| Variable | Default | Uso |
|---|---|---|
| `USDC_MINT` / `NEXT_PUBLIC_USDC_MINT` | `out/usdc-mint.json` | mint USDC-test de 6 decimales |
| `DEMO_WALLETS_FILE` | `scripts/devnet/out/demo-wallets.json` | archivo burner generado por `fund-wallets.ts` |
| `SOL_TARGET_LAMPORTS` | `1000000000` (1 SOL) | balance mínimo por wallet demo |
| `USDC_TARGET_BALANCE` | `100000000000` (100.000 USDC) | balance mínimo por ATA demo |
| `CONSORTIUM_ID` | timestamp Unix | ID u64 del consortium E2E |
| `E2E_PAYMENT_AMOUNTS` | `50000000000,25000000000` | dos pagos, en unidades base de 6 decimales |
| `AIRDROP_RETRIES` | `3` | reintentos del faucet ante red/rate-limit |
| `AIRDROP_RETRY_DELAY_MS` | `5000` | espera entre reintentos de airdrop |

`out/` está gitignored. `demo-wallets.json` contiene las cinco pubkeys top-level (`pyme1`, `pyme2`, `pyme3`, `minera`, `attester`) compatibles con el seed, más un campo `secretKeys` para que `e2e-demo.ts` pueda firmar. Esas keys son burner exclusivas de Devnet; no commitear ni reutilizarlas.

## Uso paso a paso

### 0. Preparar deployer

Necesitás una keypair fija con SOL de Devnet:

```bash
export DEPLOYER_KEYPAIR=~/.config/solana/hacka-deployer.json
```

No hace falta que sea la misma que deployó el programa. Solo paga rent/fees y actúa como admin inicial de Config.

### 1. Crear mint USDC-test

```bash
cd scripts/devnet
pnpm create-usdc-mint -- --yes
# o, en seco:
DRY_RUN=1 pnpm create-usdc-mint
```

Crea un mint SPL de 6 decimales. Genera/reutiliza:

- `out/usdc-mint-keypair.json` — address del mint;
- `~/.config/solana/hacka-usdc-mint-authority.json` — authority para mintear;
- `out/usdc-mint.json` — metadata pública del mint.

Output principal:

```text
USDC_MINT=<pubkey-del-mint>
```

Copiar ese valor a `.env` / `.env.local` del frontend/backend (`USDC_MINT` y `NEXT_PUBLIC_USDC_MINT`) y copiar la secret key de la mint authority a `USDC_MINT_AUTHORITY_SECRET` del backend **fuera de git**.

En `DRY_RUN=1` escribe `out/usdc-mint.dry-run.json`, no `usdc-mint.json`, para no apuntar a un mint inexistente.

### 2. Inicializar Config

```bash
export ATTESTER_PUBKEY=<pubkey-backend-attester>
pnpm init-config -- --yes
```

Si no hay `ATTESTER_PUBKEY`, intenta derivar la pubkey de `ATTESTER_KEYPAIR`; si tampoco existe, usa el campo `attester` de `out/demo-wallets.json` cuando ya fue generado.

Crea la ATA treasury del mint USDC-test (idempotente) e inicializa el PDA `Config` en la misma transacción con `fee_bps = 50` (0,50%). Si Config ya existe, no envía nada; imprime el contenido y avisa si difiere de los parámetros esperados.

### 3. Generar y fondear wallets demo

```bash
pnpm fund-wallets -- --yes
# o, en seco (no airdrop, solo simula mints posibles):
DRY_RUN=1 pnpm fund-wallets
```

Genera `out/demo-wallets.json` con estas cinco burner wallets:

- `pyme1` — creador y representante del consorcio E2E;
- `pyme2` — socia;
- `pyme3` — socia y receptora del remanente de redondeo;
- `minera` — pagadora externa de `distribute_payment`;
- `attester` — backend KYB/attester de Devnet.

Para cada wallet:

- hace airdrop hasta un mínimo de 1 SOL (configurable);
- crea la ATA si falta;
- mintea USDC-test hasta 100.000 USDC (configurable).

Devnet puede rate-limitar airdrops agresivamente. Si falla, reintentar más tarde o configurar `SOLANA_RPC_URL_FALLBACK`. El helper reintenta `AIRDROP_RETRIES` veces ante errores transitorios; no existe endpoint de faucet alternativo implementado.

### 4. Correr la demo E2E

```bash
pnpm e2e-demo -- --yes
# validación offline de armado/serialización, sin enviar:
DRY_RUN=1 pnpm e2e-demo
```

Flujo ejecutado:

1. `initialize_config` si falta;
2. `attest_company` ×3 para `pyme1`, `pyme2`, `pyme3` (firma `attester`);
3. `create_consortium` con shares **45/35/20** (`4500/3500/2000` bps), creator/representante `pyme1`, deadline +24 h y `reserve_bps = 0`;
4. `sign_and_fund` ×3, aportando 45/35/20 USDC-test respectivamente;
5. `set_outcome(true)` firmado por `pyme1` (`Awarded`);
6. `distribute_payment` ×2 firmado por `minera` con references únicas;
7. `release_fund` firmado por `pyme1` para devolver depósitos del fund vault.

Usa las remaining accounts de miembros en el orden exacto `pyme1`, `pyme2`, `pyme3`. Escribe `out/last-run.json` con el consortium PDA, PDAs de attestation, signatures y links Solscan.

Notas:

- El consorcio es deliberadamente **solo PyMEs locales** para cumplir `local_share_bps >= 3000` con el 100% local.
- `reserve_bps = 0` reproduce el comportamiento P0: no hay treasury operativo separado ni distribución final de reserva distinta del manejo actual de `release_fund`.
- `CONSORTIUM_ID` debe ser único por creator. El default timestamp evita colisiones en corridas normales.
- Si la Config existente usa otro attester, el script aborta porque las attestations deben ser firmadas por ese attester.

### 5. Inspeccionar estado on-chain

```bash
pnpm inspect -- --consortium <CONSORTIUM_PDA>
# o sin argumentos, usando out/last-run.json:
pnpm inspect
```

También acepta:

```bash
pnpm inspect -- --creator <CREATOR_PUBKEY> --id <CONSORTIUM_ID>
```

Imprime JSON con:

- cuenta Config y balance treasury;
- cuenta Consortium decodificada (status, members, bps, montos, contadores);
- balances de fund vault y reserve vault;
- ATAs y balances de cada miembro;
- PDAs de attestations;
- links Solscan de Devnet.

`inspect` no firma ni envía transacciones.

## Integración con seed de base de datos

`packages/db/src/seed.ts` busca automáticamente:

- `scripts/devnet/out/demo-wallets.json`
- `scripts/devnet/demo-wallets.json`

Toma las pubkeys top-level `pyme1`, `pyme2`, `pyme3`, `minera`, `attester` e ignora `secretKeys`/metadata. Por lo tanto, después de `fund-wallets` se puede correr el seed normalmente y las entidades demo quedan alineadas con las cuentas fondeadas en Devnet.

## Estructura

```text
scripts/devnet/
├── create-usdc-mint.ts
├── init-config.ts
├── fund-wallets.ts
├── e2e-demo.ts
├── inspect.ts
├── self-test.ts
├── lib/
│   ├── chain.ts      # Config, mint metadata, treasury
│   ├── keypairs.ts   # carga/generación segura de keypairs
│   ├── rpc.ts        # runtime Devnet, fallback, confirmaciones RPC
│   ├── token.ts      # ATA/mint helpers SPL Token
│   ├── tx.ts         # sign → simulate → resumen → confirm → send
│   ├── utils.ts      # JSON, montos, hashes, paths out/
│   └── wallets.ts    # burner demo wallets
└── out/              # artifacts gitignored
```

## Errores comunes

### `No existe deployer/payer`

Configurar `DEPLOYER_KEYPAIR` con una keypair JSON válida o crear `~/.config/solana/hacka-deployer.json` fuera del repo.

### `Falta el mint USDC-test`

Correr primero `pnpm create-usdc-mint -- --yes` o exportar `USDC_MINT`.

### `429` / rate-limit / timeout

Configurar:

```bash
export SOLANA_RPC_URL=https://<rpc-devnet-primario>
export SOLANA_RPC_URL_FALLBACK=https://api.devnet.solana.com
```

y reintentar. Para airdrops, esperar unos minutos: el faucet público de Devnet es muy restrictivo.

### `La terminal no es interactiva`

En CI o shells no-TTY hay que elegir explícitamente:

- `--yes` para enviar;
- `DRY_RUN=1` para solo simular.

### `El blockhash venció`

La confirmación interactiva debe hacerse rápido (~60–90 segundos). Si expira, relanzar el script; las operaciones principales son idempotentes o detectan estado existente.

## Verificación offline

```bash
pnpm self-test
pnpm typecheck
```

`self-test` valida vectores PDA exactos del cliente Codama, discriminadores/serialización de instrucciones, orden de remaining accounts, parseo de keypairs e invariantes del split 45/35/20. No hace llamadas RPC ni transacciones.
