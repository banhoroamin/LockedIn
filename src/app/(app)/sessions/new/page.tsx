// Ajout manuel d'une session passée.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { SessionForm } from "@/components/sessions/session-form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { currentDate, localDateKey, localTime } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("sessions.addTitle") };

export default async function NewSessionPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: activities } = await supabase
    .from("activities")
    .select("id, name, emoji, archived_at")
    .eq("user_id", profile.id)
    .is("archived_at", null)
    .order("sort_order");

  // Par défaut : une session d'1 h qui vient de se terminer.
  const oneHourAgo = currentDate(-3600_000);
  const today = localDateKey(currentDate(), profile.timezone);

  return (
    <>
      <PageHeader title={t("sessions.addTitle")} backHref="/sessions" />
      <SessionForm
        maxDate={today}
        activities={(activities ?? []).map((a) => ({ ...a, archived: false }))}
        defaults={{
          activity_id: activities?.[0]?.id ?? "",
          date: localDateKey(oneHourAgo, profile.timezone),
          start_time: localTime(oneHourAgo, profile.timezone),
          hours: 1,
          minutes: 0,
          note: "",
        }}
      />
    </>
  );
}
