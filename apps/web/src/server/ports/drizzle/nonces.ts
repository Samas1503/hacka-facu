import "server-only";

import { authNoncesRepo, type DbOrTx } from "@hacka/db/repos";

import type { NonceInput, NoncesStore } from "@/server/ports/nonces";

/** Adaptador Drizzle del puerto NoncesStore (consume atómico en SQL). */
export class DrizzleNoncesStore implements NoncesStore {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = authNoncesRepo(db);
  }

  async create(input: NonceInput): Promise<void> {
    await this.repo.create(input);
  }

  consume(nonce: string, wallet: string, now: Date): Promise<boolean> {
    return this.repo.consume(nonce, wallet, now);
  }
}
