"use client";

// Fait vivre le chronomètre dans le navigateur :
//  • recalcule l'affichage plusieurs fois par seconde à partir de l'état reçu du serveur
//    (heure de début, segments, pauses) — rien n'est « compté » localement, donc fermer
//    l'app ne perd rien ;
//  • détecte les fins de bloc Pomodoro → alarme + synchronisation serveur ; à la durée choisie,
//    la session est terminée : sonnerie, puis récap ;
//  • suit les sorties de l'app (onglet caché). Une app web ne peut pas distinguer
//    « écran verrouillé » de « partie sur une autre app » : au retour, on POSE LA QUESTION
//    (awayPrompt). Rien n'est compté avant la réponse ; « écran verrouillé » ne compte
//    ni sortie ni pause du mode strict ;
//  • affiche « Tu es toujours là ? » après 4 h sans interaction.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  STILL_THERE_AFTER_SECONDS,
  pauseTimer,
  reconcile,
  resumeTimer,
  skipPhase,
  timerView,
  type TimerState,
} from "@/lib/domain/timer";
import {
  confirmStillThere,
  discardSession,
  finishSession,
  pauseSession,
  reportAway,
  resumeSession,
  skipSessionPhase,
  syncSession,
} from "@/lib/actions/timer";
import type { ActiveSessionSnapshot, SessionActionResult } from "@/lib/sessions/types";
import { alarm, clearOngoing, showOngoing, unlockAudio } from "@/lib/alarm";
import { ongoingNotice } from "@/lib/domain/notifications";
import { t, type TranslationKey } from "@/lib/i18n";

const leftKey = (id: string) => `lockedin:left:${id}`;
const targetKey = (id: string) => `lockedin:target:${id}`;
// Absence en attente de réponse (gardée si l'app est fermée avant de répondre).
const awayKey = (id: string) => `lockedin:away:${id}`;

export type AwayPrompt = { leftAt: number; returnedAt: number };

function safeStorage<T>(fn: () => T): T | null {
  try {
    return fn();
  } catch {
    return null;
  }
}

export function useSessionTimer(
  initial: ActiveSessionSnapshot,
  onEnded?: () => void,
) {
  const router = useRouter();
  const [snapshot, setSnapshot] = useState(initial);
  // Décalage entre l'horloge du serveur et celle du téléphone.
  const [offset, setOffset] = useState(() => initial.serverNow - Date.now());
  const [tick, setTick] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const syncedPhase = useRef(initial.state.phase_seq);
  const left = useRef(false); // récap déjà ouvert (deux synchronisations peuvent se croiser)
  const [awayPrompt, setAwayPrompt] = useState<AwayPrompt | null>(null);

  const nowMs = tick + offset;
  // État « rejoué » localement : l'affichage change de phase pile à l'heure.
  const state = useMemo(() => reconcile(snapshot.state, nowMs), [snapshot.state, nowMs]);
  const view = useMemo(() => timerView(state, nowMs), [state, nowMs]);

  // Horloge d'affichage (4 fois par seconde).
  useEffect(() => {
    const id = setInterval(() => setTick(Date.now()), 250);
    return () => clearInterval(id);
  }, []);

  /** Applique la réponse d'une action serveur. */
  const apply = useCallback(
    (res: SessionActionResult) => {
      if (!res.ok) {
        const key = `timer.errors.${res.error}` as TranslationKey;
        toast.error(t(key) === key ? t("common.error") : t(key));
        return;
      }
      if (res.snapshot) {
        setSnapshot(res.snapshot);
        setOffset(res.snapshot.serverNow - Date.now());
        syncedPhase.current = res.snapshot.state.phase_seq;
        return;
      }
      // Plus de session en cours : terminée (→ récap) ou abandonnée.
      if (left.current) return;
      left.current = true;
      if (res.finishedId) router.push(`/sessions/${res.finishedId}/recap`);
      else {
        onEnded?.();
        router.refresh();
      }
    },
    [router, onEnded],
  );

  /**
   * Lance une action serveur. `rollback` : l'état d'avant une mise à jour « optimiste »,
   * remis en place si le serveur refuse ou ne répond pas.
   */
  const act = useCallback(
    async (fn: () => Promise<SessionActionResult>, rollback?: ActiveSessionSnapshot) => {
      setPending(true);
      try {
        const res = await fn();
        if (!res.ok && rollback) setSnapshot(rollback);
        apply(res);
      } catch {
        if (rollback) setSnapshot(rollback);
        toast.error(t("common.error"));
      } finally {
        setPending(false);
      }
    },
    [apply],
  );

  /**
   * Mise à jour « optimiste » : on applique tout de suite la même règle que le serveur
   * (fonctions pures de timer.ts) pour que l'écran réagisse sans attendre le réseau.
   * La réponse du serveur remplace ensuite cet état provisoire.
   * Renvoie l'état d'avant, pour pouvoir annuler en cas d'erreur.
   */
  function optimistic(change: (s: TimerState, nowMs: number) => TimerState) {
    const before = snapshot;
    try {
      const next = change(state, nowMs);
      syncedPhase.current = next.phase_seq; // pas d'alarme pour un changement fait à la main
      setSnapshot({ ...snapshot, state: next });
    } catch {
      // Action impossible localement (ex. déjà en pause) : on laisse le serveur trancher.
    }
    return before;
  }

  const id = snapshot.id;

  // ─── Fin de bloc Pomodoro détectée localement → alarme + synchronisation ───
  useEffect(() => {
    if (state.phase_seq > syncedPhase.current) {
      syncedPhase.current = state.phase_seq;
      const endedBreak = view.isBreak ? false : true; // on vient d'entrer en focus = une pause s'est terminée
      alarm(t("timer.phaseEndTitle"), endedBreak ? t("timer.breakEndBody") : t("timer.focusEndBody"));
      void act(() => syncSession(id));
    }
    if (state.status === "finished" && snapshot.state.status !== "finished") {
      // durée choisie (ou limite des 12 h) atteinte → synchronisation avec le serveur (système externe)
      // eslint-disable-next-line react-hooks/set-state-in-effect
      void act(() => syncSession(id));
    }
  }, [state.phase_seq, state.status, snapshot.state.status, view.isBreak, act, id]);

  // ─── Durée choisie atteinte → sonnerie (une seule fois), la session est terminée ───
  useEffect(() => {
    if (!view.targetReached) return;
    if (safeStorage(() => localStorage.getItem(targetKey(id)))) return;
    safeStorage(() => localStorage.setItem(targetKey(id), "1"));
    alarm(t("timer.targetReached"), t("timer.targetBody"), { rings: 5, url: `/sessions/${id}/recap` });
    toast.success(t("timer.targetReached"));
  }, [view.targetReached, id]);

  // Dernier état connu, lu au moment où l'on quitte l'app (sans réabonner l'écouteur 4 fois/s).
  const latestState = useRef(state);
  useEffect(() => {
    latestState.current = state;
  }, [state]);

  // ─── Sorties de l'app : question au retour ───
  const askWhereAway = useCallback(
    (prompt: AwayPrompt) => {
      safeStorage(() => localStorage.setItem(awayKey(id), JSON.stringify(prompt)));
      setAwayPrompt(prompt);
    },
    [id],
  );
  /** Réponse à « tu étais où ? » : « locked » = écran verrouillé (rien n'est compté). */
  function answerAway(where: "locked" | "left") {
    const prompt = awayPrompt;
    safeStorage(() => localStorage.removeItem(awayKey(id)));
    setAwayPrompt(null);
    if (prompt && where === "left") void act(() => reportAway(id, prompt));
  }

  // ─── Sorties de l'app (visibilitychange) ───
  useEffect(() => {
    const isFocusRunning = () =>
      state.status === "running" && !view.isBreak;

    function handleReturn() {
      const raw = safeStorage(() => localStorage.getItem(leftKey(id)));
      safeStorage(() => localStorage.removeItem(leftKey(id)));
      const leftAt = raw ? Number(raw) : null;
      const returnedAt = Date.now() + offset;
      // Session arrivée à son terme pendant l'absence : on va au récap, sans poser la question.
      const over = reconcile(latestState.current, returnedAt).status === "finished";
      if (!over && leftAt && returnedAt - leftAt >= 2000) {
        askWhereAway({ leftAt, returnedAt });
        void act(() => syncSession(id));
      } else {
        void act(() => syncSession(id)); // l'état a pu changer sur un autre appareil
      }
    }

    function onVisibility() {
      if (document.visibilityState === "hidden") {
        if (isFocusRunning()) {
          safeStorage(() => localStorage.setItem(leftKey(id), String(Date.now() + offset)));
        }
        // Heure de fin du bloc visible sur l'écran verrouillé.
        const notice = ongoingNotice(latestState.current, Date.now() + offset);
        if (notice) void showOngoing(notice.title, notice.body);
      } else {
        void clearOngoing();
        handleReturn();
      }
    }

    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [id, offset, act, askWhereAway, state.status, view.isBreak]);

  // Au chargement : l'app a peut-être été fermée pendant une sortie (iPhone qui « tue » l'app),
  // ou fermée avant que la question « tu étais où ? » ait reçu une réponse.
  useEffect(() => {
    const pendingRaw = safeStorage(() => localStorage.getItem(awayKey(id)));
    const raw = safeStorage(() => localStorage.getItem(leftKey(id)));
    let prompt: AwayPrompt | null = null;
    if (pendingRaw) {
      prompt = safeStorage(() => JSON.parse(pendingRaw) as AwayPrompt);
    } else if (raw) {
      safeStorage(() => localStorage.removeItem(leftKey(id)));
      const leftAt = Number(raw);
      const returnedAt = Date.now() + offset;
      if (returnedAt - leftAt >= 2000) prompt = { leftAt, returnedAt };
    }
    if (prompt) {
      const p = prompt;
      safeStorage(() => localStorage.setItem(awayKey(id), JSON.stringify(p)));
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAwayPrompt(p);
    }
    // une seule fois par session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const stillThere =
    state.status === "running" &&
    nowMs - new Date(snapshot.lastInteractionAt).getTime() > STILL_THERE_AFTER_SECONDS * 1000;

  return {
    snapshot,
    state,
    view,
    pending,
    stillThere,
    pause: () => act(() => pauseSession(id), optimistic((s, now) => pauseTimer(s, now, "manual"))),
    resume: () => {
      unlockAudio();
      return act(() => resumeSession(id), optimistic(resumeTimer));
    },
    skip: () => {
      unlockAudio();
      return act(() => skipSessionPhase(id), optimistic(skipPhase));
    },
    finish: () => act(() => finishSession(id)),
    /** Session arrivée à son terme mais pas encore confirmée par le serveur (réseau coupé). */
    openRecap: () => act(() => syncSession(id)),
    discard: () => act(() => discardSession(id)),
    confirmStillThere: () => act(() => confirmStillThere(id)),
    awayPrompt,
    answerAway,
  };
}
