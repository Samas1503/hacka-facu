"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { FaucetButton } from "./faucet";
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
          <FaucetButton />
          <div className="flex items-center gap-1.5">
            <span className="hidden font-mono text-[12px] text-muted-foreground sm:inline">Ver como</span>
            <Select
              aria-label="Ver la demo como"
              value={role.id}
              onValueChange={(v) => setRoleId(v as typeof role.id)}
              options={DEMO_ROLES.map((r) => ({ value: r.id, label: r.label }))}
              className="max-w-44 rounded-xs font-medium sm:max-w-none"
            />
          </div>
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-3 pb-2 md:hidden" aria-label="Secciones">
        {items.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={pathname.startsWith(href) ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-xs px-3 py-1.5 text-sm",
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
