"use client";

// Barre de navigation flottante, fixée en bas de l'écran (style application mobile).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Home, Swords, User, Users } from "lucide-react";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/", label: t("nav.home"), icon: Home },
  { href: "/stats", label: t("nav.stats"), icon: BarChart3 },
  { href: "/friends", label: t("nav.friends"), icon: Users },
  { href: "/challenges", label: t("nav.challenges"), icon: Swords },
  { href: "/profile", label: t("nav.profile"), icon: User },
];

export function BottomNav({ friendRequests = 0 }: { friendRequests?: number }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="raised fixed inset-x-3 bottom-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.5rem))] z-40 mx-auto max-w-lg rounded-[1.6rem] bg-raised"
    >
      <ul className="flex px-1">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const active =
            href === "/" ? pathname === "/" : pathname.startsWith(href) ||
              (href === "/profile" && pathname.startsWith("/settings"));
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] text-muted-foreground transition-colors hover:text-foreground",
                  active && "font-semibold text-primary",
                )}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={1.6} />
                  {/* Pastille : demandes d'ami reçues en attente */}
                  {href === "/friends" && friendRequests > 0 && (
                    <span
                      className="absolute -top-1 -right-2 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 text-primary-foreground"
                      aria-label={`${friendRequests} demande(s) d'ami`}
                    >
                      {friendRequests}
                    </span>
                  )}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
