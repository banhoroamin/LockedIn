"use client";

// Formulaire d'ajout manuel / de modification d'une session terminée.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { addManualSession, deleteSession, updateSession } from "@/lib/actions/session-history";
import { useFormAction } from "@/hooks/use-form-action";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

export type SessionFormDefaults = {
  id?: string;
  activity_id: string;
  date: string; // AAAA-MM-JJ (jour local)
  start_time: string; // HH:MM (heure locale)
  hours: number;
  minutes: number;
  note: string;
  is_manual?: boolean;
};

export function SessionForm({
  defaults,
  activities,
  maxDate,
}: {
  defaults: SessionFormDefaults;
  activities: { id: string; name: string; emoji: string; archived: boolean }[];
  maxDate: string;
}) {
  const isEdit = Boolean(defaults.id);
  const { state, pending, onSubmit } = useFormAction(isEdit ? updateSession : addManualSession);
  const [deleting, startDelete] = useTransition();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);

  function onDelete() {
    if (!defaults.id) return;
    startDelete(async () => {
      const res = await safeAction(() => deleteSession(defaults.id!));
      if (!res) return; // réseau coupé : message déjà affiché
      if (res.error) toast.error(res.error);
      else {
        toast.success(t("sessions.deleted"));
        router.push("/sessions");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {defaults.id && <input type="hidden" name="id" value={defaults.id} />}

      <Alert>
        <AlertDescription>
          {isEdit ? t("sessions.editTimeWarning") : t("sessions.manualWarning")}
        </AlertDescription>
      </Alert>

      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="activity_id">{t("timer.activity")}</Label>
        <NativeSelect id="activity_id" name="activity_id" defaultValue={defaults.activity_id} required>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>
              {a.emoji} {a.name}
              {a.archived ? ` (${t("activities.archived").toLowerCase()})` : ""}
            </option>
          ))}
        </NativeSelect>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="date">{t("sessions.date")}</Label>
          <Input id="date" name="date" type="date" max={maxDate} defaultValue={defaults.date} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="start_time">{t("sessions.startTime")}</Label>
          <Input id="start_time" name="start_time" type="time" defaultValue={defaults.start_time} required />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("sessions.duration")}</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex items-center gap-2">
            <Input name="hours" type="number" inputMode="numeric" min={0} max={12} defaultValue={defaults.hours} aria-label={t("sessions.hours")} />
            <span className="text-sm text-muted-foreground">{t("sessions.hours")}</span>
          </label>
          <label className="flex items-center gap-2">
            <Input name="minutes" type="number" inputMode="numeric" min={0} max={59} defaultValue={defaults.minutes} aria-label={t("sessions.minutes")} />
            <span className="text-sm text-muted-foreground">{t("sessions.minutes")}</span>
          </label>
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="note">{t("timer.note")}</Label>
        <Textarea id="note" name="note" maxLength={280} rows={2} defaultValue={defaults.note} />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {pending ? t("common.saving") : t("common.save")}
      </Button>

      {isEdit && (
        <Button type="button" variant="ghost" className="w-full text-destructive" onClick={() => setConfirmDelete(true)} disabled={deleting}>
          {deleting ? <Loader2 className="animate-spin" /> : <Trash2 />} {t("sessions.delete")}
        </Button>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t("sessions.deleteConfirm")}
        confirmLabel={t("sessions.delete")}
        onConfirm={onDelete}
      />
    </form>
  );
}
