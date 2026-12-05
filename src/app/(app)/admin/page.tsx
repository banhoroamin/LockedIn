// Administration (réservée au rôle admin) : membres, suppression de compte, modération du chat.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/layout/page-header";
import { DeleteUserButton, ModerateButton } from "@/components/admin/admin-buttons";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDuration } from "@/lib/domain/time";

export const metadata: Metadata = { title: "Admin" };

export default async function AdminPage() {
  const me = await requireProfile();
  if (me.role !== "admin") notFound();

  const db = createAdminClient();
  const [{ data: profiles }, { data: stats }, { data: authUsers }, { data: messages }] = await Promise.all([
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
  ]);
  const statsBy = new Map((stats ?? []).map((s) => [s.user_id, s]));
  const emailBy = new Map((authUsers?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const handleBy = new Map((profiles ?? []).map((p) => [p.id, p.handle]));
  const fmtDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "2-digit", timeZone: me.timezone });

  return (
    <div className="space-y-8">
      <PageHeader title="Admin" backHref="/profile" />

      <section className="space-y-2">
        <h2 className="font-semibold">Membres ({profiles?.length ?? 0})</h2>
        <ul className="divide-y rounded-xl border bg-card" data-testid="admin-users">
          {(profiles ?? []).map((p) => {
            const s = statsBy.get(p.id);
            return (
              <li key={p.id} className="flex items-center gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    <Link href={`/u/${p.handle}`} className="hover:underline">
                      @{p.handle}
                    </Link>
                    {p.role === "admin" && <Badge>admin</Badge>}
                    {p.is_demo && <Badge variant="secondary">démo</Badge>}
                    {!p.is_activated && <Badge variant="outline">non activé</Badge>}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {p.display_name} · {emailBy.get(p.id)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Inscrit le {fmtDate.format(new Date(p.created_at))} · {formatDuration(Number(s?.focus_seconds ?? 0))} ·{" "}
                    {Number(s?.sessions ?? 0)} session(s)
                    {s?.last_session && ` · dernière : ${fmtDate.format(new Date(s.last_session))}`} ·{" "}
                    {Number(s?.devices ?? 0)} appareil(s) notifié(s)
                  </p>
                </div>
                {p.id !== me.id && <DeleteUserButton userId={p.id} handle={p.handle} />}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">Messages des défis (50 derniers)</h2>
        {(messages ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun message.</p>
        ) : (
          <ul className="divide-y rounded-xl border bg-card" data-testid="admin-messages">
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
