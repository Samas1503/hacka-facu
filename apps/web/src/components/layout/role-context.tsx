"use client";

import { createContext, useContext, useEffect, useState } from "react";

// Roles del modo demo (Devnet). Cada uno mapea a una burner wallet de NEXT_PUBLIC_DEMO_WALLETS (#4).
export const DEMO_ROLES = [
  { id: "pyme1", label: "PyME 1 · Vial Andina", kind: "pyme" },
  { id: "pyme2", label: "PyME 2 · Logística Puna", kind: "pyme" },
  { id: "pyme3", label: "PyME 3 · SegurNOA", kind: "pyme" },
  { id: "minera", label: "Minera (demo)", kind: "minera" },
  { id: "attester", label: "Attester (plataforma)", kind: "attester" },
] as const;

export type DemoRole = (typeof DEMO_ROLES)[number];
type Ctx = { role: DemoRole; setRoleId: (id: DemoRole["id"]) => void };

const RoleContext = createContext<Ctx | null>(null);

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [roleId, setRoleId] = useState<DemoRole["id"]>("pyme1");

  useEffect(() => {
    const saved = localStorage.getItem("demo-role") as DemoRole["id"] | null;
    if (saved && DEMO_ROLES.some((r) => r.id === saved)) setRoleId(saved);
  }, []);

  const value: Ctx = {
    role: DEMO_ROLES.find((r) => r.id === roleId) ?? DEMO_ROLES[0],
    setRoleId: (id) => {
      localStorage.setItem("demo-role", id);
      setRoleId(id);
    },
  };
  return <RoleContext.Provider value={value}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const ctx = useContext(RoleContext);
  if (!ctx) throw new Error("useRole fuera de RoleProvider");
  return ctx;
}
