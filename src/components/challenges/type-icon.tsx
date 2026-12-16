// Icône dessinée d'un type de défi, seule ou dans un jeton rond en relief.
import { Flag, Flame, Handshake, Target, type LucideIcon } from "lucide-react";
import type { ChallengeType } from "@/lib/domain/challenges";
import { cn } from "@/lib/utils";

const ICONS: Record<ChallengeType, LucideIcon> = {
  solo_goal: Target,
  race: Flag,
  team_goal: Handshake,
  streak: Flame,
};

export function TypeIcon({ type, className }: { type: ChallengeType; className?: string }) {
  const Icon = ICONS[type];
  return <Icon aria-hidden strokeWidth={1.75} className={cn("size-5 shrink-0 text-primary", className)} />;
}

export function TypeToken({ type, className }: { type: ChallengeType; className?: string }) {
  return (
    <span className={cn("raised flex size-11 shrink-0 items-center justify-center rounded-full bg-raised", className)}>
      <TypeIcon type={type} />
    </span>
  );
}
