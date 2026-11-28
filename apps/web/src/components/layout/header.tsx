"use client";

import { ChevronDown, Droplets } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { DEMO_ROLES, useRole } from "./role-context";
import { useNavItems } from "./sidebar";

export function Header() {
  const { role, setRoleId } = useRole();
  const pathname = usePathname();
  const items = useNavItems();

  return (
    <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
      <div className="flex items-center gap-2 px-4 py-3 md:px-8">
        <Link href="/" className="md:hidden">
          <Logo />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          {/* TODO (#4): faucet real vía POST /api/devnet/faucet */}
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
          >
            <Droplets className="size-4" aria-hidden />
            <span className="hidden sm:inline">Fondos de prueba</span>
          </button>
          <label className="relative inline-flex items-center rounded-lg bg-card text-sm transition-colors hover:bg-secondary">
            <span className="sr-only">Ver la demo como</span>
            <span className="pointer-events-none hidden pl-3 text-muted-foreground sm:inline">Ver como</span>
            <select
              value={role.id}
              onChange={(e) => setRoleId(e.target.value as typeof role.id)}
              className="max-w-44 cursor-pointer appearance-none truncate bg-transparent py-2 pr-8 pl-3 font-medium outline-none sm:max-w-none sm:pl-1.5"
            >
              {DEMO_ROLES.map((r) => (
                <option key={r.id} value={r.id} className="bg-popover">
                  {r.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 size-4 text-muted-foreground" aria-hidden />
          </label>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden" aria-label="Secciones">
        {items.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname.startsWith(href) ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm",
              pathname.startsWith(href) ? "bg-card font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
