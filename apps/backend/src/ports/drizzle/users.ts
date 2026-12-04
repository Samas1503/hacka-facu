import { usersRepo, type DbOrTx } from "@consorcios/db/repos";

import type { UsersStore } from "../users";
import type { UserRole } from "@consorcios/shared/domain";

/** Adaptador Drizzle del puerto UsersStore sobre @consorcios/db/repos. */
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
