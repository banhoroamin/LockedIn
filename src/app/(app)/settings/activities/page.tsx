import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ActivitiesManager } from "./activities-manager";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("activities.title") };

export default async function ActivitiesPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: activities } = await supabase
    .from("activities")
    .select("*")
    .eq("user_id", profile.id)
    .order("sort_order")
    .order("created_at");

  return (
    <>
      <PageHeader
        title={t("activities.title")}
        subtitle={t("activities.subtitle")}
        backHref="/settings"
      />
      <ActivitiesManager activities={activities ?? []} />
    </>
  );
}
