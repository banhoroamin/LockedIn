"use client";

// Affichage de la session en cours : gros chrono, phase Pomodoro, boutons d'action.
// Deux variantes : "card" (page d'accueil) et "focus" (mode concentration plein écran).
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  Check,
  Expand,
  Minimize,
  MoreHorizontal,
  Pause,
  Play,
  SkipForward,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { ProgressRing } from "./progress-ring";
import { useSessionTimer } from "@/hooks/use-session-timer";
import { formatClock, formatDuration } from "@/lib/domain/time";
import { notificationsSupported } from "@/lib/alarm";
import type { PomodoroPhase } from "@/lib/domain/timer";
import type { ActiveSessionSnapshot } from "@/lib/sessions/types";
import { t, tGroup } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const PHASE_LABEL: Record<PomodoroPhase, string> = {
  focus: t("timer.phaseFocus"),
  short_break: t("timer.phaseShortBreak"),
  long_break: t("timer.phaseLongBreak"),
};

export function ActiveTimer({
  initial,
  variant = "card",
  onEnded,
}: {
  initial: ActiveSessionSnapshot;
  variant?: "card" | "focus";
  onEnded?: () => void;
}) {
  const timer = useSessionTimer(initial, onEnded);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const { snapshot, state, view, pending } = timer;
  const isPomodoro = state.mode === "pomodoro";
  const phase = state.pomodoro_phase ?? "focus";
  const waitingNext =
    state.status === "paused" &&
    state.pauses[state.pauses.length - 1]?.reason === "phase_end";

  // Chiffre principal : compte à rebours en Pomodoro, temps écoulé en chrono libre.
  const mainSeconds = isPomodoro ? (view.phaseRemaining ?? 0) : view.focusSeconds;
  // Pomodoro : le cercle se vide au fil du bloc (part restante).
  // Chrono libre avec objectif : il se remplit jusqu'à l'objectif.
  const progress = isPomodoro
    ? view.phaseDuration
      ? 1 - (view.phaseElapsed ?? 0) / view.phaseDuration
      : 0
    : state.target_seconds
      ? view.focusSeconds / state.target_seconds
      : null;
  const ringColor = view.isBreak ? "var(--success)" : "var(--primary)";
  const isFocus = variant === "focus";

  return (
    <div className={cn("flex flex-col items-center gap-5", isFocus && "gap-8")}>
      {/* Activité + note */}
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="font-serif text-3xl italic">
          <span aria-hidden className="mr-2 not-italic">
            {snapshot.activity.emoji}
          </span>
          {snapshot.activity.name}
        </span>
        {snapshot.note && <p className="max-w-xs text-sm text-muted-foreground">{snapshot.note}</p>}
      </div>

      <ProgressRing progress={progress} color={ringColor} size={isFocus ? 300 : 270}>
        {isPomodoro && (
          // aria-live : les lecteurs d'écran annoncent le changement de phase (jamais chaque seconde)
          <span aria-live="polite" className={cn("label-caps", view.isBreak ? "text-success" : "text-primary")}>
            {PHASE_LABEL[phase]}
          </span>
        )}
        <span
          className={cn(
            "font-serif font-light tracking-tight tabular-nums",
            isFocus ? "text-7xl" : "text-6xl",
            state.status === "paused" && "text-muted-foreground",
          )}
          aria-live="off"
        >
          {formatClock(mainSeconds)}
        </span>
        <span className="mt-1 text-xs text-muted-foreground" role="status">
          {state.status === "paused" && !waitingNext
            ? t("timer.paused")
            : isPomodoro
              ? t("timer.block", {
                  n: (state.focus_blocks_done % (state.pomodoro_config?.cycles ?? 4)) + (view.isBreak ? 0 : 1),
                  total: state.pomodoro_config?.cycles ?? 4,
                })
              : state.target_seconds
                ? t("timer.targetLabel", { time: formatDuration(state.target_seconds) })
                : " "}
        </span>
      </ProgressRing>

      {isPomodoro && (
        <p className="text-sm text-muted-foreground">
          {t("timer.totalFocus", { time: formatDuration(view.focusSeconds) })}
        </p>
      )}

      {waitingNext && <p className="text-center font-medium">{t("timer.waitingNext")}</p>}


      {/* Boutons principaux */}
      <div className="flex w-full max-w-sm gap-3">
        {state.status === "running" ? (
          <Button size="lg" className="flex-1" onClick={timer.pause} disabled={pending}>
            <Pause /> {t("timer.pause")}
          </Button>
        ) : (
          <Button size="lg" variant="accent" className="flex-1" onClick={timer.resume} disabled={pending}>
            <Play />
            {waitingNext ? t("timer.startNext", { phase: PHASE_LABEL[phase] }) : t("timer.resume")}
          </Button>
        )}
        <Button size="lg" variant="outline" className="flex-1" onClick={timer.finish} disabled={pending}>
          <Check /> {t("timer.finish")}
        </Button>
      </div>

      {/* Actions secondaires */}
      <div className="flex items-center gap-2">
        {isPomodoro && (
          <Button variant="ghost" size="sm" onClick={timer.skip} disabled={pending}>
            <SkipForward /> {t("timer.skip")}
          </Button>
        )}
        <Button variant="ghost" size="sm" asChild>
          {isFocus ? (
            <Link href="/">
              <Minimize /> {t("timer.exitFocusMode")}
            </Link>
          ) : (
            <Link href="/focus">
              <Expand /> {t("timer.focusMode")}
            </Link>
          )}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon-sm" variant="ghost" aria-label="Plus d'options">
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => setConfirmDiscard(true)}
            >
              <Trash2 /> {t("timer.discard")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <ConfirmDialog
          open={confirmDiscard}
          onOpenChange={setConfirmDiscard}
          title={t("timer.discardConfirm")}
          confirmLabel={t("timer.discard")}
          onConfirm={() => void timer.discard()}
        />
      </div>

      {/* Infos secondaires */}
      <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
        {snapshot.tabExits > 0 && (
          <span>
            {t("timer.awayInfo", { n: snapshot.tabExits, time: formatDuration(snapshot.awaySeconds) })}
          </span>
        )}
        {snapshot.strictModeSeconds && <span>{t("timer.strictOn", { n: snapshot.strictModeSeconds })}</span>}
        <AlertsButton />
      </div>

      {isFocus && <Quote />}

      {/* Retour après une absence : verrouillage d'écran (rien n'est compté) ou vraie sortie ? */}
      <Dialog open={!!timer.awayPrompt && !timer.stillThere}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("timer.awayTitle")}</DialogTitle>
            <DialogDescription>
              {t("timer.awayBody", {
                time: formatDuration(
                  Math.max(1, Math.round(((timer.awayPrompt?.returnedAt ?? 0) - (timer.awayPrompt?.leftAt ?? 0)) / 1000)),
                ),
              })}
            </DialogDescription>
          </DialogHeader>
          <p className="text-xs text-muted-foreground">{t("timer.awayHonesty")}</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => timer.answerAway("left")} disabled={pending}>
              {t("timer.awayLeft")}
            </Button>
            <Button onClick={() => timer.answerAway("locked")} disabled={pending}>
              {t("timer.awayLocked")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={timer.stillThere}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("timer.stillThereTitle")}</DialogTitle>
            <DialogDescription>{t("timer.stillThereBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={timer.finish} disabled={pending}>
              {t("timer.stillThereFinish")}
            </Button>
            <Button onClick={timer.confirmStillThere} disabled={pending}>
              {t("timer.stillThereYes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Bouton pour autoriser les notifications de fin de bloc (une seule fois). */
function AlertsButton() {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPermission(notificationsSupported() ? Notification.permission : "unsupported");
  }, []);

  if (permission === "unsupported" || permission === "granted") return null;
  if (permission === "denied") return <span>{t("timer.alertsBlocked")}</span>;
  return (
    <Button
      variant="link"
      size="sm"
      className="h-auto p-0 text-xs"
      onClick={async () => setPermission(await Notification.requestPermission())}
    >
      <Bell className="size-3" /> {t("timer.enableAlerts")}
    </Button>
  );
}

/** Citation choisie au hasard (mode concentration). */
function Quote() {
  const [quote, setQuote] = useState<string | null>(null);
  useEffect(() => {
    const all = tGroup("focusMode.quotes");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuote(all[Math.floor(Math.random() * all.length)]);
  }, []);
  if (!quote) return null;
  return <p className="max-w-xs text-center text-sm text-muted-foreground italic">« {quote} »</p>;
}
