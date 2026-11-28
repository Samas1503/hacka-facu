"use client";

import { Building2, FileSearch, Handshake, Home, IdCard, ShieldCheck, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useRole } from "./role-context";

const NAV = [
  { href: "/inicio", label: "Inicio", icon: Home },
  { href: "/pasaporte", label: "Mi Pasaporte", icon: IdCard },
  { href: "/directorio", label: "Directorio", icon: Building2 },
  { href: "/licitaciones", label: "Licitaciones", icon: FileSearch },
  { href: "/consorcios", label: "Consorcios", icon: Handshake },
  { href: "/cobros", label: "Cobros", icon: Wallet },
] as const;

export function Sidebar() {
  const pathname = usePathname();
  const { role } = useRole();
  const items = role.kind === "attester" ? [...NAV, { href: "/attester", label: "Attester", icon: ShieldCheck }] : NAV;

  return (
    <aside className="hidden w-56 shrink-0 flex-col gap-1 border-r border-sidebar-border bg-sidebar p-3 md:flex">
      <Link href="/" className="mb-4 px-2 py-1 text-sm font-semibold tracking-tight">
        Consorcios <span className="text-muted-foreground">Mineros</span>
      </Link>
      {items.map(({ href, label, icon: Icon }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
              active ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </Link>
        );
      })}
    </aside>
  );
}
