import type { UserRole } from "@consorcios/shared/domain";

// Puerto de usuarios. El adaptador a Drizzle llega con #6 (@consorcios/db/repos).
export interface UserRecord {
  id: string;
  wallet: string;
  role: UserRole;
  displayName: string | null;
  isDemoMinera: boolean;
}

export interface UsersStore {
  findById(id: string): Promise<UserRecord | null>;
  findByWallet(wallet: string): Promise<UserRecord | null>;
  upsertByWallet(input: { wallet: string; role: UserRole }): Promise<UserRecord>;
}
