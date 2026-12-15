"use client";

// Formulaire « Démarrer une session » : activité, mode (chrono libre / Pomodoro), réglages, note.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, PencilLine, Play, Repeat, Settings2, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ActivityToken } from "@/components/activities/activity-icon";
import { DialArcPath, DialBody } from "./dial";
import { DurationDial } from "./duration-dial";
import { startSession } from "@/lib/actions/timer";
import { unlockAudio } from "@/lib/alarm";
import { clampMinutes, pomodoroArcs } from "@/lib/domain/dial";
import type { PomodoroConfig, SessionMode } from "@/lib/domain/timer";
import type { ActiveSessionSnapshot, ActivityLite } from "@/lib/sessions/types";
import { t, type TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LAST_ACTIVITY_KEY = "lockedin:last-activity";
const LAST_TARGET_KEY = "lockedin:last-target";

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
  const [target, setTarget] = useState(0); // minutes, 0 = sans limite
  // On pré-sélectionne la dernière activité et la dernière durée utilisées (lue après l'affichage, côté navigateur).
  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_ACTIVITY_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (last && activities.some((a) => a.id === last)) setActivityId(last);
      setTarget(clampMinutes(Number(localStorage.getItem(LAST_TARGET_KEY)) || 0));
    } catch {
      /* stockage indisponible */
    }
  }, [activities]);
  const [mode, setMode] = useState<SessionMode>("stopwatch");
  const [note, setNote] = useState("");
  const [showNote, setShowNote] = useState(false);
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
      if (mode === "stopwatch") localStorage.setItem(LAST_TARGET_KEY, String(target));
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

  const inSeconds = pomo.test_seconds; // mode test admin
  const blockLabel = t("timer.dialBlocks", { unit: inSeconds ? "s" : "min", n: pomo.cycles });

  return (
    <div className="space-y-3">
      {mode === "stopwatch" ? (
        <DurationDial value={target} onChange={setTarget} />
      ) : (
        <DialBody
          ring={pomodoroArcs(pomo).map((arc) => (
            <DialArcPath
              key={arc.start}
              start={arc.start}
              length={arc.length}
              color={arc.kind === "focus" ? "var(--primary)" : "var(--success)"}
            />
          ))}
        >
          {/* Toucher le centre ouvre les réglages du Pomodoro */}
          <button
            type="button"
            onClick={() => setShowPomoSettings((v) => !v)}
            aria-expanded={showPomoSettings}
            className="flex size-full flex-col items-center justify-center rounded-full"
          >
            <span className="font-serif text-[21cqw] leading-none font-light tracking-tight tabular-nums">
              {inSeconds ?? pomo.focus}
            </span>
            <span className="mt-1.5 text-[13px] text-muted-foreground">{blockLabel}</span>
            <span className="mt-1.5 flex items-center gap-1 text-[13px] font-semibold text-primary">
              <Settings2 className="size-3.5" aria-hidden /> {t("timer.dialSettings")}
            </span>
          </button>
        </DialBody>
      )}

      {/* Mode */}
      <div role="radiogroup" aria-label={t("timer.mode")} className="sunk flex rounded-[1.1rem] bg-sunk p-1">
        {(["stopwatch", "pomodoro"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "flex h-10 flex-1 items-center justify-center gap-2 rounded-[0.85rem] text-sm font-medium transition-colors",
              mode === m ? "raised bg-raised text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {m === "stopwatch" ? <Timer className="size-4" aria-hidden /> : <Repeat className="size-4" aria-hidden />}
            {m === "stopwatch" ? t("timer.stopwatch") : t("timer.pomodoro")}
          </button>
        ))}
      </div>

      {mode === "pomodoro" && showPomoSettings && (
        <div className="raised grid grid-cols-2 gap-3 rounded-[1.5rem] bg-raised p-4">
          {(
            [
              ["focus", t("timer.focusMin"), 1, 180],
              ["short_break", t("timer.shortBreakMin"), 1, 60],
              ["long_break", t("timer.longBreakMin"), 1, 120],
              ["cycles", t("timer.cycles"), 1, 12],
            ] as const
          ).map(([field, label, min, max]) => (
            <div key={field} className="flex flex-col justify-end gap-1">
              <Label htmlFor={`pomo-${field}`} className="text-xs">
                {label}
              </Label>
              <Input
                id={`pomo-${field}`}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                className="rounded-[0.85rem]"
                value={pomo[field]}
                onChange={(e) => setPomoField(field, Math.min(max, Math.max(min, Number(e.target.value) || min)))}
              />
            </div>
          ))}
          <label className="col-span-2 flex items-center justify-between text-sm">
            {t("timer.autoContinue")}
            <Switch checked={pomo.auto_continue} onCheckedChange={(v) => setPomoField("auto_continue", v)} />
          </label>
          {isAdmin && (
            // Admin : phases de 10 s pour tester les notifications sans attendre 10 min.
            <label className="col-span-2 flex items-center justify-between text-sm">
              Mode test : phases de 10 s (admin)
              <Switch
                checked={Boolean(pomo.test_seconds)}
                onCheckedChange={(v) => setPomo((p) => ({ ...p, test_seconds: v ? 10 : undefined }))}
              />
            </label>
          )}
        </div>
      )}

      {/* Activité : jetons ; au-delà de 5, la rangée défile sur le côté */}
      <div
        role="group"
        aria-label={t("timer.activity")}
        className={cn(
          "-mx-4 flex [scrollbar-width:none] gap-1 overflow-x-auto px-4 pt-1.5 pb-1 [&::-webkit-scrollbar]:hidden",
          activities.length <= 5 && "justify-around",
        )}
      >
        {activities.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setActivityId(a.id)}
            aria-pressed={activityId === a.id}
            className={cn(
              "flex w-16 shrink-0 flex-col items-center gap-2 rounded-[1.1rem] text-xs",
              activityId === a.id ? "font-semibold text-foreground" : "text-muted-foreground",
            )}
          >
            <ActivityToken emoji={a.emoji} color={a.color} selected={activityId === a.id} />
            <span className="w-full truncate text-center">{a.name}</span>
          </button>
        ))}
      </div>

      {showNote && (
        <div className="space-y-2">
          <Label htmlFor="note">{t("timer.note")}</Label>
          <Input
            id="note"
            autoFocus
            value={note}
            maxLength={280}
            placeholder={t("timer.notePlaceholder")}
            onChange={(e) => setNote(e.target.value)}
            className="sunk h-12 rounded-[1.1rem] border-transparent bg-sunk px-4"
          />
        </div>
      )}

      <div className="flex gap-3">
        <Button
          variant="accent"
          size="lg"
          className="domed h-14 flex-1 rounded-[1.35rem] text-[17px]"
          onClick={start}
          disabled={pending || !activityId}
        >
          {pending ? <Loader2 className="animate-spin" /> : <Play />}
          {pending ? t("timer.starting") : t("timer.start")}
        </Button>
        <button
          type="button"
          onClick={() => setShowNote((v) => !v)}
          aria-label={t("timer.note")}
          aria-expanded={showNote}
          className={cn(
            "raised flex size-14 shrink-0 items-center justify-center rounded-[1.35rem] bg-raised",
            note && "text-primary", // une note est écrite, même si le champ est replié
          )}
        >
          <PencilLine className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
