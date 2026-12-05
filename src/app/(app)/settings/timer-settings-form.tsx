"use client";

// Réglages du chronomètre : Pomodoro par défaut + mode strict.
import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { updateTimerSettings } from "@/lib/actions/timer-settings";
import { useFormAction } from "@/hooks/use-form-action";
import type { PomodoroConfig } from "@/lib/domain/timer";
import { t } from "@/lib/i18n";

const STRICT_OPTIONS = [0, 10, 30, 60, 120];

export function TimerSettingsForm({
  pomodoro,
  strictModeSeconds,
}: {
  pomodoro: PomodoroConfig;
  strictModeSeconds: number | null;
}) {
  const { state, pending, onSubmit } = useFormAction(updateTimerSettings);
  useEffect(() => {
    if (state.ok) toast.success(t("common.saved"));
    if (state.error) toast.error(state.error);
  }, [state]);

  const fields = [
    ["focus", t("timer.focusMin"), 1, 180],
    ["short_break", t("timer.shortBreakMin"), 1, 60],
    ["long_break", t("timer.longBreakMin"), 1, 120],
    ["cycles", t("timer.cycles"), 1, 12],
  ] as const;

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium">{t("timerSettings.pomodoroDefaults")}</legend>
        <div className="grid grid-cols-2 gap-3">
          {fields.map(([name, label, min, max]) => (
            <div key={name} className="space-y-1">
              <Label htmlFor={`ts-${name}`} className="text-xs">
                {label}
              </Label>
              <Input
                id={`ts-${name}`}
                name={name}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                defaultValue={pomodoro[name]}
                required
              />
            </div>
          ))}
        </div>
        <label className="flex items-center justify-between text-sm">
          {t("timer.autoContinue")}
          <Switch name="auto_continue" defaultChecked={pomodoro.auto_continue} />
        </label>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="strict_mode_seconds">{t("timerSettings.strictMode")}</Label>
        <NativeSelect id="strict_mode_seconds" name="strict_mode_seconds" defaultValue={strictModeSeconds ?? 0}>
          {STRICT_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {s === 0
                ? t("timerSettings.strictOff")
                : s === 60
                  ? t("timerSettings.minute")
                  : s === 120
                    ? t("timerSettings.twoMinutes")
                    : t("timerSettings.seconds", { n: s })}
            </option>
          ))}
        </NativeSelect>
        <p className="text-xs text-muted-foreground">{t("timerSettings.strictHelp")}</p>
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t("common.save")}
      </Button>
    </form>
  );
}
