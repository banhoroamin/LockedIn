// Accueil : chronomètre (démarrer / session en cours), temps du jour, accès à l'historique.
import Link from "next/link";
import { ChevronRight, History, Plus, Swords, Trophy } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CoinIcon } from "@/components/progression/coin-icon";
import { HomeTimer } from "@/components/timer/home-timer";
import { requireProfile } from "@/lib/auth";
import { getActiveSnapshot } from "@/lib/sessions/server";
import {
  getActiveActivities,
  getTodayFocusSeconds,
  pomodoroDefaultsOf,
} from "@/lib/sessions/queries";
import { currentDate, formatDuration } from "@/lib/domain/time";
import { getLeaderboard } from "@/lib/friends/leaderboard";
import { getHomeProgress } from "@/lib/progression/server";
import { countActiveChallenges } from "@/lib/challenges/queries";
import { ordinalSuffix } from "@/lib/domain/leaderboard";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export default async function HomePage() {
  const profile = await requireProfile();
  const [snapshot, activities, todaySeconds, ranking, progress, activeChallenges] = await Promise.all([
    getActiveSnapshot(profile.id),
    getActiveActivities(profile.id),
    getTodayFocusSeconds(profile),
    getLeaderboard("friends", "week", profile, currentDate()),
    getHomeProgress(profile, currentDate()),
    countActiveChallenges(profile.id),
  ]);
  const myRank = ranking.find((r) => r.user_id === profile.id);

  const firstName = profile.display_name.split(" ")[0] || `@${profile.handle}`;
  const goalSeconds = profile.daily_goal_minutes * 60;
  const goalPct = Math.min(100, Math.round((todaySeconds / goalSeconds) * 100));

  // Date du jour en capitales (« SAMEDI 5 DÉCEMBRE »), dans le fuseau de l'utilisateur
  const today = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: profile.timezone,
  }).format(currentDate());
  // Objectif du jour en petits segments (un par quart d'heure, 16 au maximum)
  const segments = Math.min(16, Math.max(1, Math.ceil(profile.daily_goal_minutes / 15)));
  const filled = Math.floor((goalPct / 100) * segments);

  return (
    <div className="space-y-7">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <p className="label-caps">{today}</p>
          <h1 className="title-serif">
            {t("home.greetingStart")}{" "}
            <em className="text-primary">{firstName}</em>.
          </h1>
        </div>
        {/* Série, pièces et rang : petits, empilés, avec des icônes à la place des mots */}
        <ul className="flex shrink-0 flex-col items-end gap-1 pt-1 font-serif text-base tabular-nums">
          <li>
            <Link
              href="/profile"
              className="flex items-center gap-1.5 hover:text-primary"
              aria-label={t("progress.homeStreak", { n: progress.streak.current })}
            >
              <span data-testid="home-streak">{progress.streak.current}</span>
              <span aria-hidden className={progress.streak.todayDone ? "text-sm" : "text-sm grayscale"}>
                🔥
              </span>
            </Link>
          </li>
          <li>
            <Link
              href="/profile"
              className="flex items-center gap-1.5 hover:text-primary"
              aria-label={t("progress.homeCoins", { n: progress.balance })}
            >
              <span data-testid="home-coins">{progress.balance}</span>
              <CoinIcon className="size-3.5" />
            </Link>
          </li>
          {myRank && ranking.length > 1 && (
            <li>
              <Link
                href="/leaderboard"
                className="flex items-center gap-1.5 hover:text-primary"
                aria-label={t("leaderboard.homeRank", {
                  rank: myRank.rank,
                  suffix: ordinalSuffix(myRank.rank),
                  total: ranking.length,
                })}
              >
                <span data-testid="home-rank">
                  {myRank.rank}
                  {ordinalSuffix(myRank.rank)}
                </span>
                <Trophy className="size-3.5 text-primary" aria-hidden />
              </Link>
            </li>
          )}
        </ul>
      </header>

      <Card id="nouvelle-session" className="scroll-mt-6">
        <CardContent>
          <HomeTimer
            initialSnapshot={snapshot}
            activities={activities}
            pomodoroDefaults={pomodoroDefaultsOf(profile)}
            isAdmin={profile.role === "admin"}
          />
        </CardContent>
      </Card>

      {/* Progression vers l'objectif du jour */}
      <section className="space-y-2">
        <p className="flex items-baseline gap-2">
          <span className="font-serif text-2xl tabular-nums">
            {todaySeconds < 60 ? t("home.zeroToday") : formatDuration(todaySeconds)}
          </span>
          <span className="text-sm text-muted-foreground">
            {t("home.goalOf", { time: formatDuration(goalSeconds) })}
          </span>
        </p>
        <div
          className="flex gap-1"
          role="progressbar"
          aria-label={t("home.goalToday", { n: profile.daily_goal_minutes })}
          aria-valuenow={goalPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {Array.from({ length: segments }, (_, i) => (
            <span
              key={i}
              className={cn(
                "h-2 flex-1 rounded-[1px] transition-colors",
                i < filled ? "bg-primary" : "border border-border",
              )}
            />
          ))}
        </div>
      </section>

      <nav aria-label={t("home.shortcuts")} className="divide-y border-y">
        {activeChallenges > 0 && (
          <HomeRow href="/challenges" icon={<Swords className="size-4 text-primary" />}>
            <span data-testid="home-challenges">{t("challenges.homeCard", { n: activeChallenges })}</span>
          </HomeRow>
        )}
        <HomeRow href="/sessions" icon={<History className="size-4 text-muted-foreground" />}>
          {t("home.history")}
        </HomeRow>
        <HomeRow href="/sessions/new" icon={<Plus className="size-4 text-muted-foreground" />}>
          {t("home.addManual")}
        </HomeRow>
      </nav>
    </div>
  );
}

/** Ligne de raccourci (style « liste » du design Papier). */
function HomeRow({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-3 py-3.5 transition-colors hover:text-primary">
      {icon}
      <span className="flex-1 font-serif text-lg">{children}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  );
}
