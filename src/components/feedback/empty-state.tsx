// Écran « vide » commun (aucun ami, aucun défi, aucune session…), dans le style Papier :
// cadre en pointillés, petite icône, titre en Fraunces italique, explication et action facultative.
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  text,
  action,
  compact = false,
  bare = false,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  text?: string;
  action?: React.ReactNode;
  compact?: boolean; // version plus petite, à l'intérieur d'une carte ou d'une section
  bare?: boolean; // sans cadre en pointillés (ex. classement)
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 text-center",
        !bare && "rounded-[1.25rem] border border-dashed",
        "animate-in fade-in duration-300",
        compact ? "px-4 py-5" : "px-6 py-10",
        className,
      )}
      data-testid="empty-state"
    >
      {Icon && (
        <span className="flex size-11 items-center justify-center rounded-full bg-soft/60 text-primary">
          <Icon className="size-5" strokeWidth={1.6} aria-hidden />
        </span>
      )}
      <div className="max-w-xs space-y-1">
        <p className={cn("font-serif italic", compact ? "text-lg" : "text-xl")}>{title}</p>
        {text && <p className="text-sm text-muted-foreground">{text}</p>}
      </div>
      {action}
    </div>
  );
}
