// Page d'un défi : progression de chacun (en direct), résultat, actions, chat, sessions comptées.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { Coins, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { UserAvatar } from "@/components/profile/user-avatar";
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { JoinButtons, MemberActions } from "@/components/challenges/challenge-actions";
import { ChallengeChat } from "@/components/challenges/challenge-chat";
import { TYPE_EMOJI, dateRange, inTime, targetLabel } from "@/components/challenges/format";
import { requireProfile } from "@/lib/auth";
import { getChallengeDetail } from "@/lib/challenges/queries";
import { settleIfDue } from "@/lib/challenges/server";
import { getFriendIds, getUserCards } from "@/lib/friends/queries";
import { challengeDays, type ChallengeType } from "@/lib/domain/challenges";
import { medal } from "@/lib/domain/leaderboard";
import { currentDate, formatDuration, localTime } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("challenges.title") };

export default async function ChallengePage({ params }: PageProps<"/challenges/[id]">) {
  const { id } = await params;
  const profile = await requireProfile();
  const now = currentDate().getTime();
  const d = await getChallengeDetail(id, profile.id, now);
  if (!d) notFound();
  const { challenge: c, me, ranked } = d;
  const type = c.type as ChallengeType;
  const joined = me?.status === "joined";
  const active = c.status === "active";
  // Défi échu mais pas encore clôturé : on le clôture après l'affichage (la page se mettra à jour).
  if (active && d.phase === "ended") after(() => settleIfDue(id).then(() => undefined).catch((e) => console.error(e)));

  // Amis invitables : mes amis qui n'ont pas encore de ligne dans ce défi.
  const already = new Set([...ranked.map((r) => r.userId), ...d.invited.map((p) => p.user_id), ...(me ? [me.user_id] : [])]);
  const friendCards = joined && active ? await getUserCards(await getFriendIds(profile.id)) : new Map();
  const canInvite = [...friendCards.values()]
    .filter((f) => !already.has(f.id))
    .map((f) => ({ id: f.id, name: f.display_name || `@${f.handle}` }));

  const name = (userId: string) => {
    if (userId === profile.id) return t("challenges.you");
    const card = d.cards.get(userId);
    return card ? card.display_name || `@${card.handle}` : "?";
  };
  const totalDays = type === "streak" ? challengeDays(c).length : 0;
  const winners = ranked.filter((r) => r.participant.is_winner);

  return (
    <div className="space-y-6">
      <RealtimeRefresh
        channelName={`challenge-${id}`}
        tables={["challenge_participants", "challenge_sessions", "challenge_messages"]}
        filter={`challenge_id=eq.${id}`}
      />
      <PageHeader title={`${TYPE_EMOJI[type]} ${c.name}`} backHref="/challenges" />

      <section className="-mt-4 space-y-2 text-sm text-muted-foreground">
        <p>
          {t(`challenges.types.${type}`)} · {targetLabel(type, c.target_seconds)} · {dateRange(c.starts_at, c.ends_at, c.timezone)}
        </p>
        {c.description && <p className="text-foreground">{c.description}</p>}
        <div className="flex flex-wrap gap-2">
          {c.status === "finished" && <Badge variant="secondary">{t("challenges.finished")}</Badge>}
          {c.status === "cancelled" && <Badge variant="outline">{t("challenges.cancelled")}</Badge>}
          {active && d.phase === "upcoming" && <Badge variant="secondary">{t("challenges.startsIn", { when: inTime(c.starts_at, now) })}</Badge>}
          {active && d.phase === "active" && <Badge variant="secondary">{t("challenges.endsIn", { when: inTime(c.ends_at, now) })}</Badge>}
          <Badge variant="outline">
            <Coins className="text-amber-500" />
            {c.stake > 0 ? `${t("challenges.stakeEach", { n: c.stake })} · ${t("challenges.pot", { n: d.pot })}` : t("challenges.noStake")}
          </Badge>
        </div>
      </section>

      {/* Résultat */}
      {c.status === "finished" && (
        <Card className="border-amber-500/30 bg-amber-500/10" data-testid="challenge-result">
          <CardContent className="flex items-center gap-3 py-4">
            <Trophy className="size-8 shrink-0 text-amber-500" />
            <div className="text-sm">
              {winners.length > 0 ? (
                <>
                  <p className="font-semibold">
                    {type === "team_goal" ? t("challenges.teamWon") : `${t("challenges.winner")} : ${winners.map((w) => name(w.userId)).join(", ")}`}
                  </p>
                  {d.pot > 0 && <p className="text-muted-foreground">{t("challenges.pot", { n: d.pot })}</p>}
                </>
              ) : (
                <p>{ranked.some((r) => r.participant.payout > 0) ? t("challenges.refunded") : t("challenges.noWinner")}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Actions */}
      {active && (me?.status === "invited" || (!me && c.is_public) || me?.status === "declined") && (
        <JoinButtons id={id} stake={c.stake} invited={me?.status === "invited"} />
      )}
      {active && joined && (
        <MemberActions id={id} joinCode={c.join_code} isCreator={d.isCreator} canInvite={canInvite} />
      )}

      {/* Progression de l'équipe */}
      {type === "team_goal" && (
        <section className="space-y-1">
          <div className="flex justify-between text-sm">
            <span className="font-medium">{t("challenges.teamProgress")}</span>
            <span className="tabular-nums" data-testid="team-total">
              {formatDuration(d.team)} / {formatDuration(c.target_seconds)}
            </span>
          </div>
          <Bar ratio={Math.min(1, d.team / c.target_seconds)} label={t("challenges.teamProgress")} />
        </section>
      )}

      {/* Classement interne */}
      <section className="space-y-2">
        <h2 className="font-semibold">{t("challenges.participants", { n: ranked.length })}</h2>
        <ul className="space-y-2">
          {ranked.map((r) => {
            const card = d.cards.get(r.userId);
            const isMe = r.userId === profile.id;
            return (
              <li key={r.userId} className={`rounded-xl border p-3 ${isMe ? "border-primary/50 bg-primary/5" : "bg-card"}`} data-testid="challenge-participant">
                <div className="flex items-center gap-3">
                  <span className="w-6 text-center text-sm font-semibold tabular-nums">{medal(r.rank) ?? r.rank}</span>
                  <UserAvatar name={card?.display_name || card?.handle || "?"} url={card?.avatar_url ?? null} color={card?.avatar_color ?? "#7c3aed"} className="size-8 text-xs" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{name(r.userId)}</p>
                    <p className="text-xs text-muted-foreground">
                      {type === "streak"
                        ? t("challenges.days", { ok: r.daysOk, total: totalDays })
                        : formatDuration(r.totalSeconds)}
                      {r.eliminated && ` · ${t("challenges.eliminated")}`}
                      {r.reachedAt && type !== "team_goal" && type !== "streak" && ` · ${t("challenges.reached")}`}
                    </p>
                  </div>
                  {r.participant.payout > 0 && (
                    <span className="text-sm font-semibold text-amber-600">{t("challenges.won", { n: r.participant.payout })}</span>
                  )}
                </div>
                {type !== "team_goal" && <Bar ratio={r.ratio} label={name(r.userId)} className="mt-2" muted={r.eliminated} />}
              </li>
            );
          })}
          {d.invited.map((p) => (
            <li key={p.user_id} className="flex items-center gap-3 rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
              <span className="w-6" />
              {name(p.user_id)} · {t("challenges.invited")}
            </li>
          ))}
        </ul>
      </section>

      <ChallengeChat
        id={id}
        canWrite={joined && active}
        isMember={joined}
        messages={d.messages
          .filter((m) => !m.deleted_at)
          .map((m) => ({
            id: m.id,
            userId: m.user_id,
            name: name(m.user_id),
            body: m.body,
            time: localTime(new Date(m.created_at), profile.timezone),
            mine: m.user_id === profile.id,
          }))}
      />

      <section className="space-y-2">
        <h2 className="font-semibold">{t("challenges.sessions")}</h2>
        {d.sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("challenges.noSessions")}</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card">
            {d.sessions.map((s) => (
              <li key={s.id} className="flex items-center gap-3 p-3 text-sm">
                <span aria-hidden>{s.activity?.emoji ?? "⏱️"}</span>
                <span className="flex-1 truncate">
                  {name(s.userId)}
                  {s.note && <span className="text-muted-foreground"> · {s.note}</span>}
                </span>
                <span className="tabular-nums text-muted-foreground">{formatDuration(s.focus_seconds)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Bar({ ratio, label, className = "", muted = false }: { ratio: number; label: string; className?: string; muted?: boolean }) {
  const pct = Math.round(ratio * 100);
  return (
    <div className={`h-2 overflow-hidden rounded-full bg-muted ${className}`} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full rounded-full ${muted ? "bg-muted-foreground/40" : "bg-primary"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
