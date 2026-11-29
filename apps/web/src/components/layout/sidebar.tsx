"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { ATTESTER_NAV, NAV } from "./nav";
import { useRole } from "./role-context";

export function useNavItems() {
  const { role } = useRole();
  return role.kind === "attester" ? [...NAV, ATTESTER_NAV] : [...NAV];
}

export function Sidebar() {
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-3 py-5 md:flex">
      <Link href="/" className="mb-8 px-2.5">
        <Logo />
      </Link>
      <p className="mb-2 px-2.5 font-mono text-[11.5px] text-muted-foreground">Panel</p>
      <nav className="flex flex-col gap-0.5" aria-label="Secciones">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-xs px-2.5 py-2 text-sm transition-colors",
                active ? "bg-sidebar-accent font-medium text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4", active && "text-primary")} aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
