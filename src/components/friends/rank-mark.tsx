// Place dans un classement : médaille or / argent / bronze pour le podium, simple chiffre ensuite.
import { cn } from "@/lib/utils";

const METAL: Record<number, string> = { 1: "var(--gold)", 2: "var(--silver)", 3: "var(--bronze)" };

export function RankMark({
  rank,
  plain = false,
  className,
}: {
  rank: number;
  plain?: boolean; // pas de médaille (ex. personne n'a encore commencé le défi)
  className?: string;
}) {
  const metal = plain ? undefined : METAL[rank];
  return (
    <span
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full font-serif text-base font-semibold tabular-nums",
        metal ? "raised border-2" : "text-muted-foreground",
        className,
      )}
      // fond à peine teinté : le chiffre reste à l'encre, donc toujours lisible
      style={metal ? { borderColor: metal, backgroundColor: `color-mix(in srgb, ${metal} 22%, var(--raised))` } : undefined}
    >
      {rank}
    </span>
  );
}
