// Accueil : chronomètre (démarrer / session en cours), temps du jour, accès à l'historique.
import Link from "next/link";
import { ChevronRight, Coins, Flame, History, Plus, Swords, Target, Trophy } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("home.greeting", { name: firstName })}</h1>
          <p className="text-muted-foreground">{t("home.readyToFocus")}</p>
        </div>
        {/* Série et pièces : un clic mène au profil (niveau, badges) */}
        <Link href="/profile" className="flex shrink-0 gap-2 text-sm font-semibold tabular-nums">
          <span
            className="flex items-center gap-1 rounded-full bg-orange-500/10 px-2.5 py-1"
            aria-label={t("progress.homeStreak", { n: progress.streak.current })}
            data-testid="home-streak"
          >
            <Flame className={progress.streak.todayDone ? "size-4 text-orange-500" : "size-4 text-muted-foreground"} />
            {progress.streak.current}
          </span>
          <span
            className="flex items-center gap-1 rounded-full bg-amber-500/10 px-2.5 py-1"
            aria-label={t("progress.homeCoins", { n: progress.balance })}
            data-testid="home-coins"
          >
            <Coins className="size-4 text-amber-500" />
            {progress.balance}
          </span>
        </Link>
      </header>

      <Card>
        <CardContent className="py-6">
          <HomeTimer
            initialSnapshot={snapshot}
            activities={activities}
            pomodoroDefaults={pomodoroDefaultsOf(profile)}
          />
        </CardContent>
      </Card>

      {/* Progression vers l'objectif du jour */}
      <section className="space-y-2">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium">{t("home.today", { time: formatDuration(todaySeconds) })}</span>
          <span className="flex items-center gap-1 text-muted-foreground">
            <Target className="size-4" />
            {t("home.goalToday", { n: profile.daily_goal_minutes })}
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label={t("home.goalToday", { n: profile.daily_goal_minutes })}
          aria-valuenow={goalPct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${goalPct}%` }} />
        </div>
      </section>

      {/* Mon rang de la semaine parmi mes amis (seulement si j'ai des amis) */}
      {myRank && ranking.length > 1 && (
        <Link
          href="/leaderboard"
          className="flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted"
        >
          <Trophy className="size-5 shrink-0 text-amber-500" />
          <div className="flex-1 text-sm">
            <p className="font-medium">{t("leaderboard.homeCard")}</p>
            <p className="text-muted-foreground" data-testid="home-rank">
              {t("leaderboard.homeRank", { rank: myRank.rank, suffix: ordinalSuffix(myRank.rank), total: ranking.length })}
            </p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      )}

      {activeChallenges > 0 && (
        <Link
          href="/challenges"
          className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm transition-colors hover:bg-muted"
        >
          <Swords className="size-5 shrink-0 text-primary" />
          <p className="flex-1 font-medium" data-testid="home-challenges">
            {t("challenges.homeCard", { n: activeChallenges })}
          </p>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Button asChild variant="outline">
          <Link href="/sessions">
            <History /> {t("home.history")}
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/sessions/new">
            <Plus /> {t("home.addManual")}
          </Link>
        </Button>
      </div>
    </div>
  );
}
