// Stats d'un ami : deux onglets, « Ses stats » (même page que mes Stats, sans export ni partage)
// et « Comparer » (ses chiffres face aux miens, même période).
// Visible seulement si la RLS m'autorise à voir ce profil (ami, profil public ou admin).
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { UserAvatar } from "@/components/profile/user-avatar";
import { PeriodNav, StatsReportView } from "@/components/stats/stats-report";
import { CompareView } from "@/components/stats/compare-view";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getUserCardByHandle } from "@/lib/friends/queries";
import { getStreak } from "@/lib/progression/server";
import { buildStatsReport, parsePeriod } from "@/lib/stats/report";
import { normalizeHandle } from "@/lib/domain/profile";
import { currentDate, localDateKey } from "@/lib/domain/time";
import type { StatsPeriod } from "@/lib/domain/stats";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/u/[handle]/stats">): Promise<Metadata> {
  const { handle } = await params;
  return { title: `Stats · @${normalizeHandle(decodeURIComponent(handle))}` };
}

export default async function FriendStatsPage({ params, searchParams }: PageProps<"/u/[handle]/stats">) {
  const me = await requireProfile();
  const handle = normalizeHandle(decodeURIComponent((await params).handle));
  const card = await getUserCardByHandle(handle);
  if (!card || (card.is_demo && me.role !== "admin")) notFound();
  if (card.id === me.id) redirect("/stats");

  const sp = await searchParams;
  const compare = sp.view === "compare";
  const name = card.display_name || `@${card.handle}`;
  const base = `/u/${card.handle}/stats`;

  // Profil complet lisible seulement si la RLS m'y autorise : sinon, stats privées.
  const supabase = await createClient();
  const { data: full } = await supabase
    .from("profiles")
    .select("id, timezone, daily_goal_minutes, created_at")
    .eq("id", card.id)
    .maybeSingle();

  const header = (
    <>
      <Link href={`/u/${card.handle}`} className="-ml-1 inline-flex items-center text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {t("common.back")}
      </Link>
      <div className="flex items-center gap-3">
        <UserAvatar name={card.display_name || card.handle} url={card.avatar_url} color={card.avatar_color} frame={card.avatar_frame} />
        <h1 className="title-serif">{t("stats.friendTitle", { name })}</h1>
      </div>
    </>
  );

  if (!full) {
    return (
      <div className="space-y-5">
        {header}
        <Card>
          <CardContent className="flex items-center gap-3 py-6 text-sm text-muted-foreground">
            <Lock className="size-5 shrink-0" /> {t("friends.profilePrivate")}
          </CardContent>
        </Card>
      </div>
    );
  }

  // La période se lit dans MON fuseau (les deux personnes voient les mêmes dates).
  const now = currentDate();
  const today = localDateKey(now, me.timezone);
  const view = parsePeriod(sp, today);
  const query = (p: StatsPeriod, date: string, v = compare) => `${base}?period=${p}&date=${date}${v ? "&view=compare" : ""}`;

  const tabs = (
    <nav aria-label={t("stats.viewTabs")} className="flex gap-6 border-b">
      {[
        { label: t("stats.tabStats"), active: !compare, href: query(view.period, view.anchor, false) },
        { label: t("stats.tabCompare"), active: compare, href: query(view.period, view.anchor, true) },
      ].map((tab) => (
        <Link
          key={tab.label}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
            tab.active && "border-primary font-semibold text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );

  if (!compare) {
    const report = await buildStatsReport(full, view, today);
    return (
      <div className="space-y-5">
        {header}
        {tabs}
        <PeriodNav view={view} href={query} />
        <StatsReportView report={report} view={view} today={today} mine={false} />
      </div>
    );
  }

  const [mine, theirs, myStreak, theirStreak] = await Promise.all([
    buildStatsReport(me, view, today, false),
    buildStatsReport(full, view, today, false),
    getStreak(supabase, me, now),
    getStreak(supabase, full, now),
  ]);
  const firstName = card.display_name?.split(" ")[0] || `@${card.handle}`;

  return (
    <div className="space-y-5">
      {header}
      {tabs}
      <PeriodNav view={view} href={query} />
      <CompareView
        me={{
          name: me.display_name || me.handle,
          fullName: me.display_name || me.handle,
          avatarUrl: me.avatar_url,
          frame: me.avatar_frame,
          report: mine,
          streak: myStreak.current,
        }}
        friend={{
          name: firstName,
          fullName: card.display_name || card.handle,
          avatarUrl: card.avatar_url,
          frame: card.avatar_frame,
          report: theirs,
          streak: theirStreak.current,
        }}
      />
    </div>
  );
}
