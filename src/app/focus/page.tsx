// Mode concentration : écran plein, minimaliste, sans barre de navigation.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ActiveTimer } from "@/components/timer/active-timer";
import { requireProfile } from "@/lib/auth";
import { getActiveSnapshot } from "@/lib/sessions/server";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("timer.focusMode") };

export default async function FocusPage() {
  const profile = await requireProfile();
  const snapshot = await getActiveSnapshot(profile.id);
  if (!snapshot) redirect("/");

  return (
    <main className="pt-safe pb-safe flex min-h-dvh flex-1 flex-col items-center justify-center bg-background px-4 py-8">
      <ActiveTimer initial={snapshot} variant="focus" />
    </main>
  );
}
