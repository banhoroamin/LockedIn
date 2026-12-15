"use client";

// Liste des activités + fenêtres de création / modification + archivage.
import { useEffect, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Loader2, Pencil, Plus, Shapes } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { NativeSelect } from "@/components/ui/native-select";
import { FieldError } from "@/components/profile/profile-fields";
import {
  createActivity,
  setActivityArchived,
  updateActivity,
} from "@/lib/actions/activities";
import { useFormAction } from "@/hooks/use-form-action";
import { COLOR_PALETTE } from "@/lib/domain/profile";
import { ACTIVITY_ICONS, ActivityToken } from "@/components/activities/activity-icon";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Activity, ActivityCategory } from "@/types/database";
import { safeAction } from "@/lib/safe-action";

const CATEGORIES: ActivityCategory[] = [
  "study",
  "work",
  "reading",
  "sport",
  "code",
  "creative",
  "other",
];

export function ActivitiesManager({ activities }: { activities: Activity[] }) {
  const active = activities.filter((a) => !a.archived_at);
  const archived = activities.filter((a) => a.archived_at);

  return (
    <div className="space-y-6">
      <ActivityDialog
        trigger={
          <Button className="w-full">
            <Plus /> {t("activities.new")}
          </Button>
        }
      />

      {active.length === 0 ? (
        <EmptyState compact icon={Shapes} title={t("activities.empty")} />
      ) : (
        <ul className="space-y-2">
          {active.map((a) => (
            <ActivityRow key={a.id} activity={a} />
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {t("activities.archived")}
          </h2>
          <ul className="space-y-2 opacity-70">
            {archived.map((a) => (
              <ActivityRow key={a.id} activity={a} />
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ActivityRow({ activity }: { activity: Activity }) {
  const [pending, startTransition] = useTransition();
  const isArchived = Boolean(activity.archived_at);

  function toggleArchive() {
    startTransition(async () => {
      const res = await safeAction(() => setActivityArchived(activity.id, !isArchived));
      if (!res) return; // réseau coupé : message déjà affiché
      if (res.error) toast.error(res.fieldErrors?.name ?? res.error);
    });
  }

  return (
    <li className="flex items-center gap-3 rounded-sm border bg-card p-3">
      <ActivityToken emoji={activity.emoji} color={activity.color} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{activity.name}</p>
        <p className="text-xs text-muted-foreground">
          {t(`activities.categories.${activity.category}`)}
        </p>
      </div>
      <span className="size-3 rounded-full" style={{ backgroundColor: activity.color }} />
      {!isArchived && (
        <ActivityDialog
          activity={activity}
          trigger={
            <Button variant="ghost" size="icon" aria-label={t("common.edit")}>
              <Pencil />
            </Button>
          }
        />
      )}
      <Button
        variant="ghost"
        size="icon"
        disabled={pending}
        onClick={toggleArchive}
        aria-label={isArchived ? t("common.unarchive") : t("common.archive")}
      >
        {pending ? <Loader2 className="animate-spin" /> : isArchived ? <ArchiveRestore /> : <Archive />}
      </Button>
    </li>
  );
}

function ActivityDialog({
  activity,
  trigger,
}: {
  activity?: Activity;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { state, pending, onSubmit } = useFormAction(
    activity ? updateActivity : createActivity,
  );
  const [emoji, setEmoji] = useState(activity?.emoji ?? "📚");
  const [color, setColor] = useState(activity?.color ?? COLOR_PALETTE[0]);

  // Ferme la fenêtre quand le serveur confirme l'enregistrement.
  useEffect(() => {
    if (state.ok) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOpen(false);
      toast.success(t("common.saved"));
    }
  }, [state]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{activity ? activity.name : t("activities.new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          {activity && <input type="hidden" name="id" value={activity.id} />}
          <input type="hidden" name="color" value={color} />

          <div className="grid grid-cols-[5rem_1fr] gap-3">
            <div className="space-y-2">
              <Label htmlFor="emoji">{t("activities.emoji")}</Label>
              <Input
                id="emoji"
                name="emoji"
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                className="text-center text-xl"
                maxLength={16}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="name">{t("activities.name")}</Label>
              <Input
                id="name"
                name="name"
                defaultValue={activity?.name}
                maxLength={30}
                required
              />
            </div>
          </div>
          <FieldError message={state.fieldErrors?.name} />

          {/* Chaque icône enregistre l'emoji correspondant (voir ActivityIcon) */}
          <div className="grid grid-cols-6 justify-items-center gap-2">
            {ACTIVITY_ICONS.map((a) => (
              <button
                key={a.emoji}
                type="button"
                aria-label={a.label}
                aria-pressed={emoji === a.emoji}
                onClick={() => setEmoji(a.emoji)}
                className="rounded-full"
              >
                <ActivityToken emoji={a.emoji} color={color} selected={emoji === a.emoji} className="size-11" />
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <Label>{t("activities.color")}</Label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PALETTE.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={cn(
                    "size-8 rounded-full ring-offset-2 ring-offset-background",
                    color === c && "ring-2 ring-foreground",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">{t("activities.category")}</Label>
            <NativeSelect
              id="category"
              name="category"
              defaultValue={activity?.category ?? "study"}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`activities.categories.${c}`)}
                </option>
              ))}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">{t("activities.categoryHelp")}</p>
          </div>

          {state.error && <p className="text-sm text-destructive">{state.error}</p>}

          <Button type="submit" className="w-full" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {t("common.save")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
