import "server-only";

import {
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_HEADER_FORBIDDEN,
  SolanaError,
  createSolanaRpc,
} from "@solana/kit";

/** Cliente JSON-RPC de `@solana/kit` usado por los adaptadores reales. */
export type KitRpc = ReturnType<typeof createSolanaRpc>;

export type SolanaRpcConfig = {
  rpcUrl: string;
  fallbackRpcUrl?: string | undefined;
};

function isTransportFailure(error: unknown): boolean {
  if (error instanceof SolanaError) {
    const code = error.context.__code;
    return (
      code === SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR ||
      code === SOLANA_ERROR__RPC__TRANSPORT_HTTP_HEADER_FORBIDDEN
    );
  }
  // fetch/rede suele materializar como TypeError o error sin código de dominio.
  return error instanceof TypeError;
}

/**
 * Pequeño wrapper con fallback. Todas las lecturas de chain usan commitment
 * `confirmed` en el callsite; este objeto solo resuelve contra qué endpoint se
 * ejecuta cada request. No cachea cuentas: la cadena es la fuente de verdad.
 */
export class SolanaRpcClient {
  readonly primary: KitRpc;
  readonly fallback?: KitRpc;

  constructor(config: SolanaRpcConfig) {
    this.primary = createSolanaRpc(config.rpcUrl);
    this.fallback = config.fallbackRpcUrl
      ? createSolanaRpc(config.fallbackRpcUrl)
      : undefined;
  }

  /**
   * Ejecuta una lectura. Cualquier error del endpoint primario habilita el
   * fallback: incluso errores 5xx/parseo del nodo suelen ser específicos del
   * proveedor. Errores semánticos terminan igual en el fallback y se propagan.
   */
  async read<T>(operation: (rpc: KitRpc) => Promise<T>): Promise<T> {
    try {
      return await operation(this.primary);
    } catch (primaryError) {
      if (!this.fallback) throw primaryError;
      try {
        return await operation(this.fallback);
      } catch {
        // Conservamos el error original: suele ser más informativo que el del fallback.
        throw primaryError;
      }
    }
  }

  /**
   * Ejecuta un envío. Solo reintenta en fallback ante fallos de transporte/red;
   * un error de preflight o de ejecución no se oculta ni se duplica ciegamente.
   */
  async write<T>(operation: (rpc: KitRpc) => Promise<T>): Promise<T> {
    try {
      return await operation(this.primary);
    } catch (primaryError) {
      if (!this.fallback || !isTransportFailure(primaryError)) throw primaryError;
      return operation(this.fallback);
    }
  }
}

export function createSolanaRpcClient(config: SolanaRpcConfig): SolanaRpcClient {
  return new SolanaRpcClient(config);
}
