"use client";

import { createContext, useContext, useSyncExternalStore } from "react";

// Roles del modo demo (Devnet). Cada uno mapea a una burner wallet de NEXT_PUBLIC_DEMO_WALLETS (#4).
export const DEMO_ROLES = [
  { id: "pyme1", label: "Vial Andina SRL", kind: "pyme" },
  { id: "pyme2", label: "Logística Puna SA", kind: "pyme" },
  { id: "pyme3", label: "SegurNOA", kind: "pyme" },
  { id: "minera", label: "La minera", kind: "minera" },
  { id: "attester", label: "La plataforma (verificador)", kind: "attester" },
] as const;

export type DemoRole = (typeof DEMO_ROLES)[number];
type Ctx = { role: DemoRole; setRoleId: (id: DemoRole["id"]) => void };

const RoleContext = createContext<Ctx | null>(null);

const KEY = "demo-role";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const roleId = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) ?? "pyme1",
    () => "pyme1",
  );

  const value: Ctx = {
    role: DEMO_ROLES.find((r) => r.id === roleId) ?? DEMO_ROLES[0],
    setRoleId: (id) => {
      localStorage.setItem(KEY, id);
      listeners.forEach((l) => l());
    },
  };
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole fuera de RoleProvider");
  return ctx;
}
