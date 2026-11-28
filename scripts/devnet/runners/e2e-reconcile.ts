import { getReconciliationService } from "../../../apps/web/src/server/container";

/**
 * Runner auxiliar del E2E. Debe ejecutarse desde scripts/devnet con:
 *   NODE_OPTIONS=--conditions=react-server pnpm exec tsx --tsconfig ../../apps/web/tsconfig.json runners/e2e-reconcile.ts <consortiumId>
 *
 * El backend importa `server-only`; fuera de React Server Components ese paquete
 * solo resuelve a su implementación vacía con la condition `react-server`.
 */
const consortiumId = process.argv[2];
if (!consortiumId) {
  console.error("Uso: e2e-reconcile.ts <consortiumId>");
  process.exit(2);
}

try {
  const result = await getReconciliationService().reconcileConsortium(consortiumId);
  console.log(JSON.stringify(result, (_key, value) => typeof value === "bigint" ? value.toString() : value));
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : String(error));
  process.exit(1);
}
