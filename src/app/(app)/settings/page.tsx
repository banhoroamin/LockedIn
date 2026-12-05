import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, LogOut, Shapes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { AvatarUploader } from "@/components/profile/avatar-uploader";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { ProfileForm } from "./profile-form";
import { TimerSettingsForm } from "./timer-settings-form";
import { NotificationsCard } from "@/components/notifications/notifications-card";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_SETTINGS } from "@/lib/domain/notifications";
import { pomodoroDefaultsOf } from "@/lib/sessions/queries";
import { requireProfile } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("settings.title") };

export default async function SettingsPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: notif } = await supabase
    .from("notification_settings")
    .select("timer, reminder, reminder_time, streak, friends, leaderboard, challenges")
    .eq("user_id", profile.id)
    .maybeSingle();

  return (
    <>
      <PageHeader title={t("settings.title")} backHref="/profile" />
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t("settings.profileSection")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <AvatarUploader
              userId={profile.id}
              name={profile.display_name || profile.handle}
              url={profile.avatar_url}
              color={profile.avatar_color}
            />
            <ProfileForm profile={profile} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("timerSettings.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <TimerSettingsForm
              pomodoro={pomodoroDefaultsOf(profile)}
              strictModeSeconds={profile.strict_mode_seconds}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("notifications.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <NotificationsCard initial={notif ?? DEFAULT_SETTINGS} />
          </CardContent>
        </Card>

        <Link
          href="/settings/activities"
          className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors hover:bg-muted"
        >
          <Shapes className="size-5 text-primary" />
          <span className="flex-1 font-medium">{t("settings.activitiesSection")}</span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>

        <Card>
          <CardHeader>
            <CardTitle>{t("settings.appearance")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ThemeSwitcher />
          </CardContent>
        </Card>

        {/* Formulaire POST vers /auth/signout */}
        <form action="/auth/signout" method="post">
          <Button type="submit" variant="outline" className="w-full">
            <LogOut /> {t("auth.signOut")}
          </Button>
        </form>
      </div>
    </>
  );
}
