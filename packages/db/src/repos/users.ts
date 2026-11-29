import { eq } from "drizzle-orm";

import type { UserRole } from "../enums";
import { users } from "../schema";
import type { DbOrTx } from "./types";

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export function usersRepo(db: DbOrTx) {
  return {
    async findById(id: string) {
      const [row] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      return row ?? null;
    },

    async findByWallet(wallet: string) {
      const [row] = await db.select().from(users).where(eq(users.wallet, wallet)).limit(1);
      return row ?? null;
    },

    async upsertByWallet(input: {
      wallet: string;
      role?: UserRole;
      displayName?: string | null;
      isDemoMinera?: boolean;
    }) {
      const [row] = await db
        .insert(users)
        .values({
          wallet: input.wallet,
          role: input.role ?? "user",
          displayName: input.displayName ?? null,
          isDemoMinera: input.isDemoMinera ?? false,
        })
        .onConflictDoUpdate({
          target: users.wallet,
          set: {
            // No resetear flags/roles operativos en un login común: solo se
            // actualizan los campos que el caller especifica explícitamente;
            // el resto conserva lo que ya estaba en la fila.
            ...(input.role !== undefined ? { role: input.role } : {}),
            ...(input.displayName !== undefined
              ? { displayName: input.displayName }
              : {}),
            ...(input.isDemoMinera !== undefined
              ? { isDemoMinera: input.isDemoMinera }
              : {}),
            updatedAt: new Date(),
          },
        })
        .returning();
      return row;
    },

    async setRole(id: string, role: UserRole) {
      const [row] = await db
        .update(users)
        .set({ role, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();
      return row ?? null;
    },

    async listDemoMineras() {
      return db.select().from(users).where(eq(users.isDemoMinera, true));
    },
  };
}
