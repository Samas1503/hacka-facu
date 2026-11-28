"use client";

import { useRole } from "@/components/layout/role-context";
import { MineraView } from "./minera-view";
import { SocioView } from "./socio-view";

/** La pantalla cambia según el rol demo: la minera liquida, los socios consultan. */
export function CobrosView() {
  const { role } = useRole();
  return role.kind === "minera" ? <MineraView /> : <SocioView />;
}
