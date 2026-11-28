import type { NonceInput, NoncesStore } from "@/server/ports/nonces";

type NonceRecord = NonceInput & { used: boolean };

// Adaptador en memoria para dev y tests. TODO(#6): authNoncesRepo(db) hace el
// consume atómico en una sola UPDATE de Neon.
export class MemoryNoncesStore implements NoncesStore {
  private records = new Map<string, NonceRecord>();

  async create(input: NonceInput): Promise<void> {
    this.records.set(input.nonce, { ...input, used: false });
  }

  async consume(nonce: string, wallet: string, now: Date): Promise<boolean> {
    const record = this.records.get(nonce);
    if (
      !record ||
      record.used ||
      record.wallet !== wallet ||
      record.expiresAt <= now
    ) {
      return false;
    }
    record.used = true;
    return true;
  }
}
