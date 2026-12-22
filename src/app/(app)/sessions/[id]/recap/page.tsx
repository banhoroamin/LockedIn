// Écran récapitulatif affiché à la fin d'une session.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Flame, Timer } from "lucide-react";
import { ActivityMark } from "@/components/activities/activity-icon";
import { Button } from "@/components/ui/button";
import { CoinIcon } from "@/components/progression/coin-icon";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getActiveSnapshot, rowToState } from "@/lib/sessions/server";
import { splitSessionCoins } from "@/lib/domain/points";
import { TIER_LABEL, badgeById } from "@/lib/domain/progression";
import { BadgeMedal } from "@/components/progression/badge-medal";
import { getSessionBadges } from "@/lib/progression/server";
import { getRecapChallenges } from "@/lib/challenges/queries";
import { RecapChallenges } from "@/components/challenges/recap-challenges";
import { RecapEffect } from "@/components/shop/recap-effect";
import type { ChallengeType } from "@/lib/domain/challenges";
import { formatDuration } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("recap.title") };

export default async function RecapPage({ params }: PageProps<"/sessions/[id]/recap">) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();
  const load = () =>
    supabase
      .from("sessions")
      .select("*, activity:activities(name, emoji, color)")
      .eq("id", id)
      .eq("user_id", profile.id)
      .maybeSingle();
  let { data: session } = await load();
  // Notification « temps terminé » touchée avant que la session soit enregistrée : on la termine ici.
  if (session && session.status !== "finished") {
    await getActiveSnapshot(profile.id);
    ({ data: session } = await load());
  }
  if (!session || session.status !== "finished") notFound();

  const state = rowToState(session);
  const [badgeIds, recapChallenges] = await Promise.all([
    getSessionBadges(id),
    session.is_manual ? Promise.resolve([]) : getRecapChallenges(id, profile.id),
  ]);
  const unlocked = badgeIds.map(badgeById).filter((b) => b !== undefined);
  const challenges = recapChallenges.map((c) => ({ ...c, type: c.type as ChallengeType }));
  const coins = splitSessionCoins(session.coins_earned, session.streak_days);
  const end = new Date(session.ended_at!).getTime();
  const activity = session.activity;
  // Temps « hors focus » = durée totale − focus (pauses Pomodoro + pauses manuelles).
  const offFocus = Math.max(0, Math.round((end - new Date(session.started_at).getTime()) / 1000) - session.focus_seconds);
  const hour = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: profile.timezone });
  const when = `${hour.format(new Date(session.started_at))} – ${hour.format(new Date(end))}`;

  const figures = [
    { label: t("recap.breaks"), value: formatDuration(offFocus) },
    { label: t("recap.pauses"), value: String(state.pauses.filter((p) => p.reason !== "phase_end").length) },
    {
      label: t("recap.away"),
      value: session.tab_exits === 0 ? "0" : t("recap.awayValue", { n: session.tab_exits, time: formatDuration(session.away_seconds) }),
    },
  ];

  return (
    <div className="space-y-7 pt-2">
      <RecapEffect effect={profile.recap_effect} />
      <header className="space-y-2">
        <p className="label-caps">
          {activity && (
            <>
              <ActivityMark emoji={activity.emoji} color={activity.color} className="mr-1.5" />
              {activity.name} ·{" "}
            </>
          )}
          {when}
        </p>
        <h1 className="title-serif">
          {t("recap.titleStart")} <em className="text-primary">{t("recap.titleEnd")}</em>
        </h1>
      </header>

      <p className="flex items-baseline gap-3">
        <span className="font-serif text-7xl font-light tracking-tight tabular-nums">
          {formatDuration(session.focus_seconds)}
        </span>
        <span className="text-muted-foreground">{t("recap.ofFocus")}</span>
      </p>

      <dl className="grid grid-cols-3 surface gap-3 p-4">
        {figures.map(({ label, value }) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-serif text-2xl tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {/* Pièces : le total, puis la part du focus et la part du bonus de série (en pièces) */}
      <section className="animate-in zoom-in-95 fade-in surface p-5 duration-300" data-testid="recap-coins">
        <h2 className="flex items-center gap-2 font-serif text-3xl text-primary">
          <CoinIcon className="size-6" />+{session.coins_earned} {t("recap.coinsUnit")}
        </h2>
        {session.is_manual ? (
          <p className="mt-2 text-sm text-muted-foreground">{t("recap.manualNoCoins")}</p>
        ) : (
          <dl className="mt-3 divide-y border-t text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt className="flex items-center gap-2">
                <Timer className="size-4 text-muted-foreground" aria-hidden /> {t("recap.coinsFocus")}
              </dt>
              <dd className="font-serif text-base text-coin tabular-nums">+{coins.focus}</dd>
            </div>
            {coins.bonus > 0 && (
              <div className="flex items-center justify-between py-2.5">
                <dt className="flex items-center gap-2">
                  <Flame className="size-4 text-primary" aria-hidden /> {t("recap.streakBonus", { n: session.streak_days })}
                </dt>
                <dd className="font-serif text-base text-coin tabular-nums">+{coins.bonus}</dd>
              </div>
            )}
          </dl>
        )}
      </section>

      {unlocked.length > 0 && (
        <section className="space-y-3" data-testid="recap-badges">
          <h2 className="label-caps">{t("recap.newBadges")}</h2>
          <ul className="grid grid-cols-2 gap-2">
            {unlocked.map((b, i) => (
              <li
                key={b.id}
                className="animate-in fade-in slide-in-from-bottom-2 flex items-center gap-2 surface p-3 duration-300 fill-mode-both"
                style={{ animationDelay: `${150 + i * 120}ms` }}
              >
                {/* la médaille « tombe » en place, un peu après la carte */}
                <BadgeMedal
                  icon={b.icon}
                  tier={b.tier}
                  earned
                  size={44}
                  className="lockedin-medal"
                  style={{ animationDelay: `${300 + i * 120}ms` }}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{b.name}</p>
                  {b.tier !== "unique" && <p className="text-xs text-muted-foreground">{TIER_LABEL[b.tier]}</p>}
                  <p className="text-xs text-coin">+{b.reward}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {session.note && <p className="font-serif text-lg text-muted-foreground italic">« {session.note} »</p>}

      {challenges.length > 0 && <RecapChallenges sessionId={id} items={challenges} />}

      <div className="space-y-3">
        <Button asChild size="lg" className="w-full">
          <Link href="/#nouvelle-session">{t("recap.newSession")}</Link>
        </Button>
        <Button asChild size="lg" variant="outline" className="w-full">
          <Link href="/">{t("recap.backHome")}</Link>
        </Button>
        <Button asChild variant="link" className="w-full">
          <Link href={`/sessions/${id}`}>{t("recap.edit")}</Link>
        </Button>
      </div>
    </div>
  );
}
