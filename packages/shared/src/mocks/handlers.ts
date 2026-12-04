import {
  fixtureApprove,
  fixtureApproveContract,
  fixtureAttesterQueue,
  fixtureAuthNonce,
  fixtureAuthVerify,
  fixtureCompanies,
  fixtureCompatibility,
  fixtureConfirmTx,
  fixtureConsortium,
  fixtureConsortia,
  fixtureCreateCompany,
  fixtureDocuments,
  fixtureFaucet,
  fixtureGenerateContract,
  fixtureGetConsortium,
  fixtureGetTender,
  fixtureCompany,
  fixtureMe,
  fixturePayments,
  fixturePreparePayment,
  fixturePrepareTx,
  fixtureRevoke,
  fixtureTender,
  fixtureTenders,
  fixtureVerify,
} from "./fixtures";

/**
 * Mapa METHOD /ruta → fixture para el front con `NEXT_PUBLIC_USE_MOCKS=1`.
 * Las rutas dinámicas usan el patrón con `:param`.
 */
export const mockHandlers: Record<string, unknown> = {
  "GET /api/auth/nonce": fixtureAuthNonce,
  "POST /api/auth/verify": fixtureAuthVerify,
  "POST /api/auth/logout": { ok: true as const },
  "GET /api/me": fixtureMe,

  "POST /api/companies": fixtureCreateCompany,
  "GET /api/companies": fixtureCompanies,
  "GET /api/companies/:id": fixtureCompany,

  "POST /api/companies/:id/documents": fixtureDocuments.items[0],
  "GET /api/companies/:id/documents": fixtureDocuments,

  "GET /api/attester/queue": fixtureAttesterQueue,
  "POST /api/attester/companies/:id/approve": fixtureApprove,
  "POST /api/attester/companies/:id/revoke": fixtureRevoke,

  "POST /api/tenders": fixtureTender,
  "GET /api/tenders": fixtureTenders,
  "GET /api/tenders/:id": fixtureGetTender,
  "PATCH /api/tenders/:id": fixtureGetTender,

  "POST /api/consortia": fixtureConsortium,
  "GET /api/consortia": fixtureConsortia,
  "GET /api/consortia/:id": fixtureGetConsortium,
  "PATCH /api/consortia/:id": fixtureGetConsortium,
  "GET /api/consortia/:id/compatibility": fixtureCompatibility,
  "POST /api/consortia/:id/contract/generate": fixtureGenerateContract,
  "POST /api/consortia/:id/contract/approve": fixtureApproveContract,
  "POST /api/consortia/:id/tx/:action": fixturePrepareTx,
  "POST /api/consortia/:id/payments/prepare": fixturePreparePayment,
  "GET /api/consortia/:id/payments": fixturePayments,

  "POST /api/tx/confirm": fixtureConfirmTx,
  "GET /api/verify/:pda": fixtureVerify,
  "POST /api/devnet/faucet": fixtureFaucet,
};

function matchPattern(pattern: string, path: string): boolean {
  const patternParts = pattern.split("/");
  const pathParts = path.split("/");
  if (patternParts.length !== pathParts.length) return false;
  return patternParts.every(
    (part, i) => part.startsWith(":") || part === pathParts[i],
  );
}

/**
 * Resuelve un fixture para `METHOD` + path (con o sin prefijo `/api`).
 * Devuelve `undefined` si no hay mock.
 */
export function resolveMock(
  method: string,
  path: string,
): unknown | undefined {
  const normalized = path.startsWith("/api")
    ? path
    : `/api${path.startsWith("/") ? path : `/${path}`}`;
  const keyExact = `${method.toUpperCase()} ${normalized}`;
  if (keyExact in mockHandlers) {
    return mockHandlers[keyExact];
  }
  for (const [key, value] of Object.entries(mockHandlers)) {
    const [m, pattern] = key.split(" ");
    if (m !== method.toUpperCase()) continue;
    if (matchPattern(pattern, normalized)) return value;
  }
  return undefined;
}

export { mockHandlers as handlers };
