// Historique des sessions, regroupées par jour (dans le fuseau de l'utilisateur).
import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentDate, dayLabel, formatDuration, localDateKey, localTime } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("sessions.title") };

const PAGE_DAYS = 30;

export default async function SessionsPage({ searchParams }: PageProps<"/sessions">) {
  const profile = await requireProfile();
  const sp = await searchParams;
  const days = Math.min(3650, Math.max(PAGE_DAYS, Number(sp.days) || PAGE_DAYS));
  const since = currentDate(-days * 86400_000);

  const supabase = await createClient();
  const { data: sessions } = await supabase
    .from("sessions")
    .select("id, started_at, ended_at, focus_seconds, status, mode, is_manual, note, activity:activities(name, emoji, color)")
    .eq("user_id", profile.id)
    .gte("started_at", since.toISOString())
    .order("started_at", { ascending: false });

  // Regroupement par jour local.
  const groups = new Map<string, NonNullable<typeof sessions>>();
  for (const s of sessions ?? []) {
    const key = localDateKey(new Date(s.started_at), profile.timezone);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }

  return (
    <>
      <PageHeader
        title={t("sessions.title")}
        backHref="/"
        action={
          <Button asChild size="sm">
            <Link href="/sessions/new">
              <Plus /> {t("common.add")}
            </Link>
          </Button>
        }
      />

      {groups.size === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{t("sessions.empty")}</p>
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([day, list]) => {
            const total = list.reduce((acc, s) => acc + s.focus_seconds, 0);
            return (
              <section key={day} className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <h2 className="font-semibold">{dayLabel(day, profile.timezone)}</h2>
                  <span className="text-sm text-muted-foreground">{formatDuration(total)}</span>
                </div>
                <ul className="space-y-2">
                  {list.map((s) => {
                    const live = s.status !== "finished";
                    return (
                      <li key={s.id}>
                        <Link
                          href={live ? "/" : `/sessions/${s.id}`}
                          className="flex items-center gap-3 rounded-xl border bg-card p-3 transition-colors hover:bg-muted"
                        >
                          <span
                            className="flex size-10 shrink-0 items-center justify-center rounded-lg text-xl"
                            style={{ backgroundColor: `${s.activity?.color ?? "#7c3aed"}26` }}
                          >
                            {s.activity?.emoji ?? "⏱️"}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">{s.activity?.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {localTime(new Date(s.started_at), profile.timezone)}
                              {s.ended_at && ` – ${localTime(new Date(s.ended_at), profile.timezone)}`}
                              {s.note && ` · ${s.note}`}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-1">
                              {live && <Badge>{t("sessions.inProgress")}</Badge>}
                              {s.is_manual && <Badge variant="outline">✍️ {t("sessions.manualBadge")}</Badge>}
                              {s.mode === "pomodoro" && <Badge variant="secondary">🍅 {t("sessions.pomodoroBadge")}</Badge>}
                            </div>
                          </div>
                          <span className="font-mono text-sm font-medium tabular-nums">
                            {live ? "…" : formatDuration(s.focus_seconds)}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <div className="mt-6 flex justify-center">
        <Button asChild variant="ghost">
          <Link href={`/sessions?days=${days + PAGE_DAYS}`} scroll={false}>
            {t("sessions.loadMore")}
          </Link>
        </Button>
      </div>
    </>
  );
}
