// Petits textes partagés par les écrans des défis.
import type { ChallengeType } from "@/lib/domain/challenges";
import { formatDuration } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const TYPE_EMOJI: Record<ChallengeType, string> = {
  solo_goal: "🎯",
  race: "🏁",
  team_goal: "🤝",
  streak: "🔥",
};

/** « 10 h au total », « 30 min par jour »… */
export function targetLabel(type: ChallengeType, seconds: number): string {
  const time = formatDuration(seconds);
  if (type === "streak") return t("challenges.targetLabelDaily", { time });
  if (type === "team_goal") return t("challenges.targetLabelTeam", { time });
  return t("challenges.targetLabelTotal", { time });
}

/** Dates de début / fin (fin incluse) dans le fuseau du défi. */
export function dateRange(startsAt: string, endsAt: string, tz: string): string {
  const fmt = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: tz });
  return t("challenges.dates", {
    from: fmt.format(new Date(startsAt)),
    to: fmt.format(new Date(Date.parse(endsAt) - 1)),
  });
}

/** « dans 3 j », « dans 5 h » */
export function inTime(iso: string, nowMs: number): string {
  const sec = Math.max(0, (Date.parse(iso) - nowMs) / 1000);
  if (sec < 3600) return `dans ${Math.max(1, Math.round(sec / 60))} min`;
  if (sec < 86_400) return `dans ${Math.round(sec / 3600)} h`;
  return `dans ${Math.round(sec / 86_400)} j`;
}
