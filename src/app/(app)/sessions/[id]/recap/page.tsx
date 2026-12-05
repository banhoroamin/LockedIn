// Écran récapitulatif affiché à la fin d'une session.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Coins, Coffee, DoorOpen, PauseCircle, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { rowToState } from "@/lib/sessions/server";
import { penalizedPauseDurations } from "@/lib/domain/timer";
import { countPenalizedPauses, pauseMultiplier, streakBonus } from "@/lib/domain/points";
import { BADGE_REWARD, badgeById } from "@/lib/domain/progression";
import { getSessionBadges } from "@/lib/progression/server";
import { getRecapChallenges } from "@/lib/challenges/queries";
import { RecapChallenges } from "@/components/challenges/recap-challenges";
import type { ChallengeType } from "@/lib/domain/challenges";
import { formatDuration } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("recap.title") };

export default async function RecapPage({ params }: PageProps<"/sessions/[id]/recap">) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("sessions")
    .select("*, activity:activities(name, emoji, color)")
    .eq("id", id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (!session || session.status !== "finished") notFound();

  const state = rowToState(session);
  const [badgeIds, recapChallenges] = await Promise.all([
    getSessionBadges(id),
    session.is_manual ? Promise.resolve([]) : getRecapChallenges(id, profile.id),
  ]);
  const unlocked = badgeIds.map(badgeById).filter((b) => b !== undefined);
  const challenges = recapChallenges.map((c) => ({ ...c, type: c.type as ChallengeType }));
  const bonusPct = Math.round(streakBonus(session.streak_days) * 100);
  const end = new Date(session.ended_at!).getTime();
  const penalized = countPenalizedPauses(penalizedPauseDurations(state, end));
  const pct = Math.round(pauseMultiplier(penalized) * 100);
  const activity = session.activity;
  // Temps « hors focus » = durée totale − focus (pauses Pomodoro + pauses manuelles).
  const offFocus = Math.max(0, Math.round((end - new Date(session.started_at).getTime()) / 1000) - session.focus_seconds);

  const items = [
    { icon: Timer, label: t("recap.focus"), value: formatDuration(session.focus_seconds) },
    { icon: Coffee, label: t("recap.breaks"), value: formatDuration(offFocus) },
    { icon: PauseCircle, label: t("recap.pauses"), value: String(state.pauses.filter((p) => p.reason !== "phase_end").length) },
    {
      icon: DoorOpen,
      label: t("recap.away"),
      value:
        session.tab_exits === 0
          ? t("recap.awayNone")
          : t("recap.awayValue", { n: session.tab_exits, time: formatDuration(session.away_seconds) }),
    },
  ];

  return (
    <div className="space-y-6 pt-4">
      <header className="space-y-2 text-center">
        <p className="text-5xl">{activity?.emoji ?? "⏱️"}</p>
        <h1 className="text-2xl font-bold">{t("recap.title")}</h1>
        <p className="text-muted-foreground">{activity?.name}</p>
      </header>

      <Card className="border-amber-500/30 bg-amber-500/10">
        <CardContent className="flex items-center gap-4 py-5">
          <Coins className="size-10 text-amber-500" />
          <div>
            <p className="text-sm text-muted-foreground">{t("recap.coins")}</p>
            <p className="text-3xl font-bold">+{session.coins_earned}</p>
            <p className="text-xs text-muted-foreground">
              {session.is_manual ? t("recap.manualNoCoins") : t("recap.coinsDetail", { pct })}
            </p>
            {!session.is_manual && bonusPct > 0 && (
              <p className="text-xs font-medium text-orange-600 dark:text-orange-400">
                {t("recap.streakBonus", { pct: bonusPct, n: session.streak_days })}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {unlocked.length > 0 && (
        <section className="space-y-2" data-testid="recap-badges">
          <h2 className="text-center font-semibold">{t("recap.newBadges")}</h2>
          <ul className="space-y-2">
            {unlocked.map((b) => (
              <li key={b.id} className="flex items-center gap-3 rounded-xl border bg-card p-3">
                <span className="text-3xl" aria-hidden>
                  {b.emoji}
                </span>
                <div className="flex-1">
                  <p className="font-medium">{b.name}</p>
                  <p className="text-xs text-muted-foreground">{b.description}</p>
                </div>
                <span className="text-sm font-semibold text-amber-600">+{BADGE_REWARD}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        {items.map(({ icon: Icon, label, value }) => (
          <Card key={label}>
            <CardContent className="space-y-1 py-4">
              <Icon className="size-5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className="text-lg font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {session.note && <p className="text-center text-sm text-muted-foreground">« {session.note} »</p>}

      {challenges.length > 0 && <RecapChallenges sessionId={id} items={challenges} />}

      <div className="grid grid-cols-2 gap-3">
        <Button asChild variant="outline">
          <Link href={`/sessions/${id}`}>{t("common.edit")}</Link>
        </Button>
        <Button asChild>
          <Link href="/">{t("recap.newSession")}</Link>
        </Button>
      </div>
    </div>
  );
}
