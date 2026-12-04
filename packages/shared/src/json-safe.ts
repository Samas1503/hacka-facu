/**
 * Los eventos decodificados de la cadena traen bigint (montos u64/u128,
 * timestamps, ids). JSONB no los serializa nativamente ("Do not know how to
 * serialize a BigInt"); para persistirlos en tx_log los volvemos strings de
 * forma recursiva. Mismo criterio que `jsonSafe` de scripts/devnet.
 */
export function jsonSafe(value: unknown): unknown {
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) return value.map(jsonSafe);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        jsonSafe(v),
      ]),
    );
  }
  return value;
}
