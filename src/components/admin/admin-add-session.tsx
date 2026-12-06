"use client";

// Admin : ajouter une session terminée pour un autre membre (page Admin et page d'un défi).
// La session est « manuelle » (0 pièce) ; depuis un défi, elle peut compter tout de suite.
import { useId, useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { adminAddSession, adminListActivities } from "@/lib/actions/admin";
import { safeAction } from "@/lib/safe-action";

type Activity = { id: string; name: string; emoji: string };

export function AdminAddSession({
  userId,
  userName,
  challenge,
  defaultDate,
  size = "sm",
}: {
  userId: string;
  userName: string;
  /** Depuis la page d'un défi : la session peut compter pour ce défi. */
  challenge?: { id: string; name: string; editable: boolean };
  defaultDate: string; // AAAA-MM-JJ
  size?: "sm" | "xs";
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [activities, setActivities] = useState<Activity[] | null>(null);
  const [timezone, setTimezone] = useState("");
  const [loading, startLoading] = useTransition();
  const [saving, startSaving] = useTransition();
  const [error, setError] = useState("");

  function onOpenChange(next: boolean) {
    setOpen(next);
    setError("");
    if (next && activities === null) {
      // Les activités du membre sont chargées seulement à l'ouverture.
      startLoading(async () => {
        const res = await safeAction(() => adminListActivities(userId));
        if (!res) return;
        if (!res.ok) setError(res.error);
        else {
          setActivities(res.activities);
          setTimezone(res.timezone);
        }
      });
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const num = (k: string) => Number(form.get(k) || 0);
    startSaving(async () => {
      setError("");
      const res = await safeAction(() =>
        adminAddSession({
          userId,
          activityId: String(form.get("activity") ?? ""),
          date: String(form.get("date") ?? ""),
          startTime: String(form.get("start") ?? ""),
          hours: num("hours"),
          minutes: num("minutes"),
          note: String(form.get("note") ?? ""),
          challengeId: challenge && form.get("count") === "on" ? challenge.id : undefined,
        }),
      );
      if (!res) return;
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success(`Session ajoutée pour ${userName}`);
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <Button
        type="button"
        size={size}
        variant="outline"
        onClick={() => onOpenChange(true)}
        aria-label={`Ajouter une session pour ${userName}`}
      >
        <Plus /> Session
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Session pour {userName}</DialogTitle>
          <DialogDescription>
            Session terminée, marquée « manuelle » (0 pièce). Elle compte pour sa série et ses stats.
            {timezone && ` Heure de son fuseau (${timezone}).`}
          </DialogDescription>
        </DialogHeader>

        {loading || activities === null ? (
          error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Chargement…
            </p>
          )
        ) : activities.length === 0 ? (
          <p className="text-sm text-muted-foreground">Ce membre n&apos;a aucune activité.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor={`${id}-activity`}>Activité</Label>
              <NativeSelect id={`${id}-activity`} name="activity" required>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.emoji} {a.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor={`${id}-date`}>Date</Label>
                <Input id={`${id}-date`} name="date" type="date" defaultValue={defaultDate} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${id}-start`}>Début</Label>
                <Input id={`${id}-start`} name="start" type="time" defaultValue="09:00" required />
              </div>
            </div>
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Durée</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2">
                  <Input name="hours" type="number" inputMode="numeric" min={0} max={12} defaultValue={1} aria-label="Heures" />
                  <span className="text-sm text-muted-foreground">h</span>
                </label>
                <label className="flex items-center gap-2">
                  <Input name="minutes" type="number" inputMode="numeric" min={0} max={59} defaultValue={0} aria-label="Minutes" />
                  <span className="text-sm text-muted-foreground">min</span>
                </label>
              </div>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor={`${id}-note`}>Note (facultatif)</Label>
              <Input id={`${id}-note`} name="note" maxLength={280} placeholder="Ajoutée par l'admin" />
            </div>
            {challenge?.editable && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="count" defaultChecked className="size-5 accent-primary" />
                Compter pour « {challenge.name} »
              </label>
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={saving}>
              {saving && <Loader2 className="animate-spin" />} Ajouter la session
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
