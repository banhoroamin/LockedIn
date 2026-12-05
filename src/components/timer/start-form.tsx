"use client";

// Formulaire « Démarrer une session » : activité, mode (chrono libre / Pomodoro), réglages, note.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Play, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { startSession } from "@/lib/actions/timer";
import { unlockAudio } from "@/lib/alarm";
import type { PomodoroConfig, SessionMode } from "@/lib/domain/timer";
import type { ActiveSessionSnapshot, ActivityLite } from "@/lib/sessions/types";
import { t, type TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TARGETS = [0, 25, 45, 60, 90, 120, 180];
const LAST_ACTIVITY_KEY = "lockedin:last-activity";

export function StartForm({
  activities,
  pomodoroDefaults,
  onStarted,
}: {
  activities: ActivityLite[];
  pomodoroDefaults: PomodoroConfig;
  onStarted: (snapshot: ActiveSessionSnapshot) => void;
}) {
  const [activityId, setActivityId] = useState(activities[0]?.id ?? "");
  // On pré-sélectionne la dernière activité utilisée (lue après l'affichage, côté navigateur).
  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_ACTIVITY_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (last && activities.some((a) => a.id === last)) setActivityId(last);
    } catch {
      /* stockage indisponible */
    }
  }, [activities]);
  const [mode, setMode] = useState<SessionMode>("stopwatch");
  const [target, setTarget] = useState(0);
  const [note, setNote] = useState("");
  const [pomo, setPomo] = useState<PomodoroConfig>(pomodoroDefaults);
  const [showPomoSettings, setShowPomoSettings] = useState(false);
  const [pending, setPending] = useState(false);

  if (activities.length === 0) {
    return (
      <div className="space-y-3 text-center">
        <p className="text-muted-foreground">{t("timer.noActivity")}</p>
        <Button asChild variant="outline">
          <Link href="/settings/activities">{t("settings.activitiesSection")}</Link>
        </Button>
      </div>
    );
  }

  async function start() {
    unlockAudio(); // autorise le son de l'alarme (iPhone)
    setPending(true);
    try {
      localStorage.setItem(LAST_ACTIVITY_KEY, activityId);
    } catch {
      /* ignoré */
    }
    const res = await startSession({
      activityId,
      note,
      mode,
      targetMinutes: mode === "stopwatch" && target > 0 ? target : null,
      pomodoro: mode === "pomodoro" ? pomo : undefined,
    });
    setPending(false);
    if (!res.ok) {
      const key = `timer.errors.${res.error}` as TranslationKey;
      toast.error(t(key) === key ? t("common.error") : t(key));
      return;
    }
    if (res.snapshot) onStarted(res.snapshot);
  }

  const setPomoField = (field: keyof PomodoroConfig, value: number | boolean) =>
    setPomo((p) => ({ ...p, [field]: value }));

  return (
    <div className="space-y-5">
      {/* Activité */}
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t("timer.activity")}</legend>
        <div className="flex flex-wrap gap-2">
          {activities.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setActivityId(a.id)}
              aria-pressed={activityId === a.id}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition",
                activityId === a.id ? "font-medium" : "opacity-70 hover:opacity-100",
              )}
              style={
                activityId === a.id
                  ? { borderColor: a.color, backgroundColor: `${a.color}33` }
                  : undefined
              }
            >
              <span>{a.emoji}</span> {a.name}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Mode */}
      <div role="radiogroup" aria-label={t("timer.mode")} className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
        {(["stopwatch", "pomodoro"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "rounded-md py-2 text-sm font-medium transition",
              mode === m ? "bg-background shadow-sm" : "text-muted-foreground",
            )}
          >
            {m === "stopwatch" ? `⏱️ ${t("timer.stopwatch")}` : `🍅 ${t("timer.pomodoro")}`}
          </button>
        ))}
      </div>

      {mode === "stopwatch" ? (
        <div className="space-y-2">
          <Label htmlFor="target">{t("timer.target")}</Label>
          <NativeSelect id="target" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
            {TARGETS.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? t("timer.targetNone") : m >= 60 ? `${m / 60} h${m % 60 ? ` ${m % 60}` : ""}` : `${m} min`}
              </option>
            ))}
          </NativeSelect>
        </div>
      ) : (
        <div className="space-y-3 rounded-lg border p-3">
          <button
            type="button"
            onClick={() => setShowPomoSettings((v) => !v)}
            className="flex w-full items-center justify-between text-sm"
          >
            <span>
              {pomo.focus}/{pomo.short_break}/{pomo.long_break} min · {pomo.cycles} {t("timer.cycles").toLowerCase()}
            </span>
            <Settings2 className="size-4 text-muted-foreground" />
          </button>
          {showPomoSettings && (
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["focus", t("timer.focusMin"), 1, 180],
                  ["short_break", t("timer.shortBreakMin"), 1, 60],
                  ["long_break", t("timer.longBreakMin"), 1, 120],
                  ["cycles", t("timer.cycles"), 1, 12],
                ] as const
              ).map(([field, label, min, max]) => (
                <div key={field} className="space-y-1">
                  <Label htmlFor={`pomo-${field}`} className="text-xs">
                    {label}
                  </Label>
                  <Input
                    id={`pomo-${field}`}
                    type="number"
                    inputMode="numeric"
                    min={min}
                    max={max}
                    value={pomo[field]}
                    onChange={(e) =>
                      setPomoField(field, Math.min(max, Math.max(min, Number(e.target.value) || min)))
                    }
                  />
                </div>
              ))}
              <label className="col-span-2 flex items-center justify-between text-sm">
                {t("timer.autoContinue")}
                <Switch
                  checked={pomo.auto_continue}
                  onCheckedChange={(v) => setPomoField("auto_continue", v)}
                />
              </label>
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="note">{t("timer.note")}</Label>
        <Input
          id="note"
          value={note}
          maxLength={280}
          placeholder={t("timer.notePlaceholder")}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      <Button size="lg" className="h-14 w-full text-base" onClick={start} disabled={pending || !activityId}>
        {pending ? <Loader2 className="animate-spin" /> : <Play />}
        {pending ? t("timer.starting") : t("timer.start")}
      </Button>
    </div>
  );
}
