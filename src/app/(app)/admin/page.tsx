// Administration (réservée au rôle admin) : tableau de bord, membres (recherche, ajout de
// session, suppression de compte), modération du chat.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { ModerateButton } from "@/components/admin/admin-buttons";
import { AdminMembers } from "@/components/admin/admin-members";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentDate, formatDuration, localDateKey } from "@/lib/domain/time";
import { AdminChart, type AdminPoint } from "@/components/admin/admin-chart";

const PERIODS = [7, 30, 90] as const;

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const me = await requireProfile();
  if (me.role !== "admin") notFound();
  const asked = Number((await searchParams).days);
  const days = (PERIODS as readonly number[]).includes(asked) ? asked : 30;

  const db = createAdminClient();
  const [{ data: profiles }, { data: stats }, { data: authUsers }, { data: messages }, { data: daily }, { data: overview }] = await Promise.all([
    db
      .from("profiles")
      .select("id, handle, display_name, role, is_activated, is_demo, created_at")
      .order("created_at", { ascending: false }),
    db.rpc("admin_user_stats"),
    db.auth.admin.listUsers({ perPage: 1000 }),
    db
      .from("challenge_messages")
      .select("id, body, created_at, deleted_at, user_id, challenge:challenges(id, name)")
      .order("created_at", { ascending: false })
      .limit(50),
    db.rpc("admin_daily_stats", { p_days: days, p_timezone: me.timezone }),
    db.rpc("admin_overview"),
  ]);
  const statsBy = new Map((stats ?? []).map((s) => [s.user_id, s]));
  const emailBy = new Map((authUsers?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const handleBy = new Map((profiles ?? []).map((p) => [p.id, p.handle]));
  const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "2-digit", timeZone: me.timezone });

  // Graphiques : un point par jour.
  const fmtDay = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
  const points: AdminPoint[] = (daily ?? []).map((d) => {
    const date = new Date(`${d.day}T00:00:00Z`);
    return {
      label: String(date.getUTCDate()),
      title: fmtDay.format(date),
      active: Number(d.active_users),
      sessions: Number(d.sessions),
      hours: Math.round(Number(d.focus_seconds) / 360) / 10, // heures, 1 décimale
      newUsers: Number(d.new_users),
      earned: Number(d.coins_earned),
      spent: Number(d.coins_spent),
      sent: Number(d.notif_sent),
      failed: Number(d.notif_failed),
    };
  });
  const sum = (key: string) => points.reduce((acc, p) => acc + Number(p[key] ?? 0), 0);
  const o = overview?.[0];
  const kpis = [
    { label: "Membres", value: String(o?.members ?? 0) },
    { label: "Actifs 7 j", value: String(o?.active_7d ?? 0) },
    { label: "Actifs 30 j", value: String(o?.active_30d ?? 0) },
    { label: "Focus 7 j", value: formatDuration(Number(o?.focus_7d ?? 0)) },
    { label: "Pièces en circulation", value: String(o?.coins_total ?? 0) },
    { label: "Dépensées en boutique", value: String(o?.coins_spent_shop ?? 0) },
    { label: "Jokers en réserve", value: String(o?.jokers_stock ?? 0) },
    { label: "Jokers utilisés", value: String(o?.jokers_used ?? 0) },
  ];

  return (
    <div className="space-y-8">
      <PageHeader title="Admin" backHref="/profile" />

      <section className="space-y-3" data-testid="admin-dashboard">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label-caps">Tableau de bord</h2>
          <nav className="flex gap-1 text-sm" aria-label="Période">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={`/admin?days=${p}`}
                aria-current={p === days ? "page" : undefined}
                className={`rounded-sm px-2 py-0.5 ${p === days ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
              >
                {p} j
              </Link>
            ))}
          </nav>
        </div>
        <p className="text-xs text-muted-foreground">Comptes de démo exclus.</p>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-sm border bg-card p-2">
              <dt className="text-xs text-muted-foreground">{k.label}</dt>
              <dd className="figure-serif text-xl tabular-nums">{k.value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-2 sm:grid-cols-2">
          <AdminChart
            title="Membres actifs par jour"
            total={`${Math.max(0, ...points.map((p) => Number(p.active)))} max`}
            data={points}
            series={[{ key: "active", name: "Actifs", color: "var(--chart-1)" }]}
          />
          <AdminChart
            title="Heures de focus"
            total={`${Math.round(sum("hours"))} h`}
            data={points}
            series={[{ key: "hours", name: "Focus", color: "var(--chart-1)" }]}
            unit=" h"
          />
          <AdminChart
            title="Sessions terminées"
            total={String(sum("sessions"))}
            data={points}
            series={[{ key: "sessions", name: "Sessions", color: "var(--chart-2)" }]}
          />
          <AdminChart
            title="Nouveaux comptes"
            total={String(sum("newUsers"))}
            data={points}
            series={[{ key: "newUsers", name: "Inscriptions", color: "var(--chart-2)" }]}
          />
          <AdminChart
            title="Pièces gagnées / dépensées"
            total={`+${sum("earned")} / −${sum("spent")}`}
            data={points}
            series={[
              { key: "earned", name: "Gagnées", color: "var(--coin)" },
              { key: "spent", name: "Boutique", color: "var(--chart-3)" },
            ]}
          />
          <AdminChart
            title="Notifications"
            total={`${sum("sent")} envoyées${sum("failed") ? ` · ${sum("failed")} échecs` : ""}`}
            data={points}
            series={[
              { key: "sent", name: "Envoyées", color: "var(--success)" },
              { key: "failed", name: "Échecs", color: "var(--destructive)" },
            ]}
          />
        </div>
      </section>

      <AdminMembers
        meId={me.id}
        today={localDateKey(currentDate(), me.timezone)}
        members={(profiles ?? []).map((p) => {
          const s = statsBy.get(p.id);
          return {
            id: p.id,
            handle: p.handle,
            displayName: p.display_name,
            email: emailBy.get(p.id) ?? "",
            role: p.role,
            isDemo: p.is_demo,
            isActivated: p.is_activated,
            details:
              `Inscrit le ${fmtDate.format(new Date(p.created_at))} · ${formatDuration(Number(s?.focus_seconds ?? 0))} · ` +
              `${Number(s?.sessions ?? 0)} session(s)` +
              (s?.last_session ? ` · dernière : ${fmtDate.format(new Date(s.last_session))}` : "") +
              ` · ${Number(s?.devices ?? 0)} appareil(s) notifié(s)`,
          };
        })}
      />

      <section className="space-y-2">
        <h2 className="label-caps">Messages des défis (50 derniers)</h2>
        {(messages ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun message.</p>
        ) : (
          <ul className="divide-y rounded-sm border bg-card" data-testid="admin-messages">
            {(messages ?? []).map((m) => (
              <li key={m.id} className="flex items-start gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className={m.deleted_at ? "text-muted-foreground line-through" : ""}>{m.body}</p>
                  <p className="text-xs text-muted-foreground">
                    @{handleBy.get(m.user_id) ?? "?"} ·{" "}
                    {m.challenge && (
                      <Link href={`/challenges/${m.challenge.id}`} className="hover:underline">
                        {m.challenge.name}
                      </Link>
                    )}{" "}
                    · {fmtDate.format(new Date(m.created_at))}
                  </p>
                </div>
                <ModerateButton messageId={m.id} hidden={Boolean(m.deleted_at)} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
