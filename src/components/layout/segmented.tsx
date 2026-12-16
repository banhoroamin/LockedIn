// Sélecteur à segments : rainure creusée, choix actif en relief (comme Chrono / Pomodoro sur l'accueil).
// `SegmentedNav` = liens (la période, la vue… sont dans l'adresse) ; `segmentClass` sert aussi aux boutons.
import Link from "next/link";
import { cn } from "@/lib/utils";

export const segmentTrack = "sunk flex rounded-[1.1rem] bg-sunk p-1";

export function segmentClass(active: boolean) {
  return cn(
    "flex min-h-9 flex-1 items-center justify-center rounded-[0.85rem] px-2 text-center text-sm font-medium transition-colors",
    active ? "surface rounded-[0.85rem] text-foreground" : "text-muted-foreground hover:text-foreground",
  );
}

export function SegmentedNav({
  label,
  items,
}: {
  label: string;
  items: { key: string; label: string; href: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className={segmentTrack}>
      {items.map((it) => (
        <Link
          key={it.key}
          href={it.href}
          scroll={false}
          aria-current={it.active ? "page" : undefined}
          className={segmentClass(it.active)}
        >
          {it.label}
        </Link>
      ))}
    </nav>
  );
}
