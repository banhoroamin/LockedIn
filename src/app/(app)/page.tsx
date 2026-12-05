// Accueil. À l'étape 2, le chronomètre prendra place ici ; à l'étape 4, les amis « locked in ».
import { Target, Timer } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { t } from "@/lib/i18n";

export default async function HomePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: activities } = await supabase
    .from("activities")
    .select("id, name, emoji, color")
    .eq("user_id", profile.id)
    .is("archived_at", null)
    .order("sort_order");

  const firstName = profile.display_name.split(" ")[0] || `@${profile.handle}`;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">
          {t("home.greeting", { name: firstName })}
        </h1>
        <p className="text-muted-foreground">{t("home.readyToFocus")}</p>
      </header>

      <Card className="overflow-hidden border-primary/30 bg-gradient-to-br from-primary/15 to-transparent">
        <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
          <Timer className="size-10 text-primary" />
          <p className="font-mono text-5xl font-semibold tabular-nums">00:00:00</p>
          <p className="text-sm text-muted-foreground">{t("home.timerSoon")}</p>
        </CardContent>
      </Card>

      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Target className="size-4" />
        {t("home.goalToday", { n: profile.daily_goal_minutes })}
      </div>

      <div className="flex flex-wrap gap-2">
        {activities?.map((a) => (
          <span
            key={a.id}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm"
            style={{ borderColor: `${a.color}66`, backgroundColor: `${a.color}1a` }}
          >
            <span>{a.emoji}</span>
            {a.name}
          </span>
        ))}
      </div>
    </div>
  );
}
