// Icône « pièce » du design Papier : disque doré avec un anneau intérieur.
import { cn } from "@/lib/utils";

export function CoinIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} aria-hidden>
      <circle cx="8" cy="8" r="8" fill="var(--coin)" />
      <circle cx="8" cy="8" r="4.5" fill="none" stroke="var(--card)" strokeWidth="1.2" />
    </svg>
  );
}
