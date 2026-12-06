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
  isAdmin = false,
  onStarted,
}: {
  activities: ActivityLite[];
  pomodoroDefaults: PomodoroConfig;
  isAdmin?: boolean;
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
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                activityId === a.id
                  ? "border-foreground bg-foreground font-medium text-background"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{a.emoji}</span> {a.name}
            </button>
          ))}
        </div>
      </fieldset>

      {/* Mode */}
      <div role="radiogroup" aria-label={t("timer.mode")} className="flex gap-6 border-b">
        {(["stopwatch", "pomodoro"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "-mb-px border-b-2 border-transparent pb-2 text-sm text-muted-foreground transition-colors hover:text-foreground",
              mode === m && "border-primary font-semibold text-foreground",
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
        <div className="space-y-3 rounded-sm border p-3">
          <button
            type="button"
            onClick={() => setShowPomoSettings((v) => !v)}
            className="flex w-full items-center justify-between text-sm"
          >
            <span>
              {pomo.test_seconds
                ? `🧪 ${pomo.test_seconds} s / ${pomo.test_seconds} s / ${pomo.test_seconds} s`
                : `${pomo.focus}/${pomo.short_break}/${pomo.long_break} min`}{" "}
              · {pomo.cycles} {t("timer.cycles").toLowerCase()}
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
              {isAdmin && (
                // Admin : phases de 10 s pour tester les notifications sans attendre 10 min.
                <label className="col-span-2 flex items-center justify-between text-sm">
                  🧪 Mode test : phases de 10 s (admin)
                  <Switch
                    checked={Boolean(pomo.test_seconds)}
                    onCheckedChange={(v) => setPomo((p) => ({ ...p, test_seconds: v ? 10 : undefined }))}
                  />
                </label>
              )}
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

      <Button size="lg" className="w-full" onClick={start} disabled={pending || !activityId}>
        {pending ? <Loader2 className="animate-spin" /> : <Play />}
        {pending ? t("timer.starting") : t("timer.start")}
      </Button>
    </div>
  );
}
