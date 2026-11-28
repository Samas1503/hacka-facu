import type { UserRecord, UsersStore } from "@/server/ports/users";

// Adaptador en memoria para dev y tests. TODO(#6): reemplazar por
// usersRepo(db) de @hacka/db/repos.
export class MemoryUsersStore implements UsersStore {
  private byId = new Map<string, UserRecord>();
  private byWallet = new Map<string, UserRecord>();

  async findById(id: string): Promise<UserRecord | null> {
    return this.byId.get(id) ?? null;
  }

  async findByWallet(wallet: string): Promise<UserRecord | null> {
    return this.byWallet.get(wallet) ?? null;
  }

  async upsertByWallet({
    wallet,
    role,
  }: {
    wallet: string;
    role: UserRecord["role"];
  }): Promise<UserRecord> {
    const existing = this.byWallet.get(wallet);
    const user: UserRecord = existing
      ? { ...existing, role }
      : {
          id: crypto.randomUUID(),
          wallet,
          role,
          displayName: null,
          isDemoMinera: false,
        };
    this.byId.set(user.id, user);
    this.byWallet.set(wallet, user);
    return user;
  }
}
