"use client";

import { Droplets, UserRound } from "lucide-react";
import { DEMO_ROLES, useRole } from "./role-context";

export function Header() {
  const { role, setRoleId } = useRole();
  return (
    <header className="flex items-center justify-end gap-2 border-b border-border px-4 py-2.5 md:px-6">
      <label className="flex items-center gap-2 rounded-lg bg-card px-2.5 py-1.5 text-sm">
        <UserRound className="size-4 text-muted-foreground" aria-hidden />
        <span className="sr-only">Rol de la demo</span>
        <select
          value={role.id}
          onChange={(e) => setRoleId(e.target.value as typeof role.id)}
          className="bg-transparent outline-none"
        >
          {DEMO_ROLES.map((r) => (
            <option key={r.id} value={r.id} className="bg-popover">
              {r.label}
            </option>
          ))}
        </select>
      </label>
      {/* TODO (#4): faucet real vía POST /api/devnet/faucet y conexión de wallet con @solana/kit-plugin-wallet */}
      <button type="button" className="flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground">
        <Droplets className="size-4" aria-hidden />
        Faucet
      </button>
    </header>
  );
}
