import { spawnSync } from "node:child_process";

/**
 * Wrapper del E2E API. La implementación vive en scripts/devnet/e2e-api.ts porque
 * ese subpackage tiene las dependencias Solana/tsx necesarias sin instalar paquetes
 * nuevos en la raíz del monorepo.
 *
 * Uso:
 *   E2E_API_BASE_URL=http://localhost:3105 tsx scripts/e2e-api.ts
 * o directamente:
 *   E2E_API_BASE_URL=http://localhost:3105 pnpm --dir scripts/devnet exec tsx e2e-api.ts
 */
const result = spawnSync(
  "pnpm",
  ["--dir", "scripts/devnet", "exec", "tsx", "e2e-api.ts", ...process.argv.slice(2)],
  {
    stdio: "inherit",
    env: process.env,
    cwd: process.cwd(),
  },
);

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status ?? 1);
