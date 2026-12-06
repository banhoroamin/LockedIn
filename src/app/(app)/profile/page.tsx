// Mon profil (vue) : carte, niveau, série, pièces et badges.
import Link from "next/link";
import { Settings, Shield, ShoppingBag, Target, Globe, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { UserAvatar } from "@/components/profile/user-avatar";
import { ProfileTitle } from "@/components/profile/profile-title";
import { ProgressCard } from "@/components/progression/progress-card";
import { BadgeGrid } from "@/components/progression/badge-grid";
import { requireProfile } from "@/lib/auth";
import { getProgress } from "@/lib/progression/server";
import { currentDate } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export default async function ProfilePage() {
  const profile = await requireProfile();
  const progress = await getProgress(profile, profile.id, currentDate());
  const since = new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: profile.timezone,
  }).format(new Date(profile.created_at));

  return (
    <div className="space-y-6">
      <div className="flex justify-end gap-1">
        {profile.role === "admin" && (
          <Button asChild variant="ghost" size="icon" aria-label="Admin">
            <Link href="/admin">
              <Shield />
            </Link>
          </Button>
        )}
        <Button asChild variant="ghost" size="icon" aria-label={t("settings.title")}>
          <Link href="/settings">
            <Settings />
          </Link>
        </Button>
      </div>

      <section className="flex flex-col items-center gap-3 text-center">
        <UserAvatar
          name={profile.display_name || profile.handle}
          url={profile.avatar_url}
          color={profile.avatar_color}
          frame={profile.avatar_frame}
          className="size-24 text-2xl"
        />
        <div>
          <h1 className="title-serif">{profile.display_name}</h1>
          <p className="text-muted-foreground">@{profile.handle}</p>
          <ProfileTitle title={profile.title} className="text-sm" />
        </div>
        {profile.bio && <p className="max-w-xs text-sm">{profile.bio}</p>}
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="secondary">
            <Target /> {t("profile.goalPerDay", { n: profile.daily_goal_minutes })}
          </Badge>
          <Badge variant="secondary">
            {profile.visibility === "public" ? <Globe /> : <Users />}
            {profile.visibility === "public"
              ? t("profile.visibilityPublic")
              : t("profile.visibilityFriends")}
          </Badge>
          {profile.role === "admin" && <Badge>admin</Badge>}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("profile.memberSince", { date: since })}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button asChild variant="outline">
            <Link href="/settings">{t("profile.editProfile")}</Link>
          </Button>
          <Button asChild variant="accent">
            <Link href="/shop">
              <ShoppingBag /> Boutique
            </Link>
          </Button>
        </div>
      </section>

      <ProgressCard progress={progress} />
      <BadgeGrid owned={progress.badges.map((b) => b.badge_id)} />
    </div>
  );
}
