// Accueil : soleil (objectif du jour), cadran pour démarrer ou session en cours, raccourcis.
import Link from "next/link";
import { ChevronRight, Flame, History, Plus, Swords, Trophy } from "lucide-react";
import { SunHeader } from "@/components/home/sun-header";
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

  // « mardi 15 décembre », dans le fuseau de l'utilisateur
  const today = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: profile.timezone,
  }).format(currentDate());

  return (
    <>
      <SunHeader
        ratio={Math.min(1, todaySeconds / goalSeconds)}
        label={t("home.goalToday", { n: profile.daily_goal_minutes })}
        time={todaySeconds < 60 ? t("home.zeroToday") : formatDuration(todaySeconds)}
        goal={todaySeconds >= goalSeconds ? t("home.goalDone") : t("home.goalOf", { time: formatDuration(goalSeconds) })}
      >
        <header className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate font-serif text-[1.65rem] leading-tight tracking-tight">
              {t("home.greeting", { name: firstName })}
            </h1>
            <p className="text-[13px]">{today}</p>
          </div>
          {/* Série, pièces et rang */}
          <ul className="raised flex shrink-0 rounded-full bg-raised px-1.5 text-[13px] font-semibold text-foreground tabular-nums">
            <li>
              <Link href="/profile" className={STAT} aria-label={t("progress.homeStreak", { n: progress.streak.current })}>
                <Flame
                  className={cn("size-4", progress.streak.todayDone ? "fill-primary text-primary" : "text-muted-foreground")}
                  aria-hidden
                />
                <span data-testid="home-streak">{progress.streak.current}</span>
              </Link>
            </li>
            <li>
              <Link href="/shop" className={STAT} aria-label={t("progress.homeCoins", { n: progress.balance })}>
                <CoinIcon className="size-3.5" />
                <span data-testid="home-coins">{progress.balance}</span>
              </Link>
            </li>
            {myRank && ranking.length > 1 && (
              <li>
                <Link
                  href="/leaderboard"
                  className={STAT}
                  aria-label={t("leaderboard.homeRank", {
                    rank: myRank.rank,
                    suffix: ordinalSuffix(myRank.rank),
                    total: ranking.length,
                  })}
                >
                  <Trophy className="size-3.5 text-primary" aria-hidden />
                  <span data-testid="home-rank">
                    {myRank.rank}
                    {ordinalSuffix(myRank.rank)}
                  </span>
                </Link>
              </li>
            )}
          </ul>
        </header>
      </SunHeader>

      {/* Panneau arrondi posé sur le paysage */}
      <div
        id="nouvelle-session"
        className="relative -mx-4 -mt-7 scroll-mt-6 space-y-6 rounded-t-[2rem] bg-background px-4 pt-4 shadow-[0_-14px_30px_-12px_rgb(30_12_5/40%)]"
      >
        <HomeTimer
          initialSnapshot={snapshot}
          activities={activities}
          pomodoroDefaults={pomodoroDefaultsOf(profile)}
          isAdmin={profile.role === "admin"}
        />

        <nav aria-label={t("home.shortcuts")} className="raised divide-y rounded-[1.5rem] bg-raised px-4">
          {activeChallenges > 0 && (
            <HomeRow href="/challenges" icon={<Swords className="size-4.5 text-primary" />}>
              <span data-testid="home-challenges">{t("challenges.homeCard", { n: activeChallenges })}</span>
            </HomeRow>
          )}
          <HomeRow href="/sessions" icon={<History className="size-4.5 text-muted-foreground" />}>
            {t("home.history")}
          </HomeRow>
          <HomeRow href="/sessions/new" icon={<Plus className="size-4.5 text-muted-foreground" />}>
            {t("home.addManual")}
          </HomeRow>
        </nav>
      </div>
    </>
  );
}

const STAT = "flex min-h-9 items-center gap-1 px-1.5";

/** Ligne de raccourci. */
function HomeRow({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex min-h-13 items-center gap-3 font-medium transition-colors hover:text-primary">
      {icon}
      <span className="flex-1">{children}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  );
}
