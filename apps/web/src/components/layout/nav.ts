import { Building2, FileSearch, Handshake, Home, IdCard, ShieldCheck, Wallet } from "lucide-react";

export const NAV = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/consorcios", label: "Consorcios", icon: Handshake },
  { href: "/licitaciones", label: "Licitaciones", icon: FileSearch },
  { href: "/directorio", label: "Directorio", icon: Building2 },
  { href: "/pasaporte", label: "Mi pasaporte", icon: IdCard },
  { href: "/cobros", label: "Cobros", icon: Wallet },
] as const;

export const ATTESTER_NAV = { href: "/attester", label: "Verificación", icon: ShieldCheck } as const;
