import "server-only";

import { usersRepo, type DbOrTx } from "@hacka/db/repos";

import type { UsersStore } from "@/server/ports/users";
import type { UserRole } from "@hacka/shared/domain";

/** Adaptador Drizzle del puerto UsersStore sobre @hacka/db/repos. */
export class DrizzleUsersStore implements UsersStore {
  private readonly repo;

  constructor(db: DbOrTx) {
    this.repo = usersRepo(db);
  }

  findById(id: string) {
    return this.repo.findById(id);
  }

  findByWallet(wallet: string) {
    return this.repo.findByWallet(wallet);
  }

  upsertByWallet(input: { wallet: string; role: UserRole }) {
    return this.repo.upsertByWallet(input);
  }
}
