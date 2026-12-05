// Modification / suppression d'une session terminée.
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { SessionForm } from "@/components/sessions/session-form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { localDateKey, localTime } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("sessions.editTitle") };

export default async function EditSessionPage({ params }: PageProps<"/sessions/[id]">) {
  const { id } = await params;
  const profile = await requireProfile();
  const supabase = await createClient();

  const [{ data: session }, { data: activities }] = await Promise.all([
    supabase.from("sessions").select("*").eq("id", id).eq("user_id", profile.id).maybeSingle(),
    supabase
      .from("activities")
      .select("id, name, emoji, archived_at")
      .eq("user_id", profile.id)
      .order("sort_order"),
  ]);
  if (!session) notFound();
  if (session.status !== "finished") redirect("/"); // la session en cours se gère depuis l'accueil

  const start = new Date(session.started_at);
  // Activités proposées : les actives + celle de la session (même si archivée).
  const options = (activities ?? [])
    .filter((a) => !a.archived_at || a.id === session.activity_id)
    .map((a) => ({ id: a.id, name: a.name, emoji: a.emoji, archived: Boolean(a.archived_at) }));

  return (
    <>
      <PageHeader title={t("sessions.editTitle")} backHref="/sessions" />
      <SessionForm
        maxDate={localDateKey(new Date(), profile.timezone)}
        activities={options}
        defaults={{
          id: session.id,
          activity_id: session.activity_id,
          date: localDateKey(start, profile.timezone),
          start_time: localTime(start, profile.timezone),
          hours: Math.floor(session.focus_seconds / 3600),
          minutes: Math.floor((session.focus_seconds % 3600) / 60),
          note: session.note,
          is_manual: session.is_manual,
        }}
      />
    </>
  );
}
