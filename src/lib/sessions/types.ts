// Types partagés entre le serveur et le navigateur pour les sessions.
import type { TimerState } from "@/lib/domain/timer";

export type ActivityLite = { id: string; name: string; emoji: string; color: string };

/** Ce que le navigateur reçoit pour afficher la session en cours. */
export type ActiveSessionSnapshot = {
  id: string;
  note: string;
  activity: ActivityLite;
  state: TimerState;
  tabExits: number;
  awaySeconds: number;
  lastInteractionAt: string;
  strictModeSeconds: number | null;
  /** Heure du serveur au moment de l'envoi : permet de corriger une horloge de téléphone décalée. */
  serverNow: number;
};

export type SessionActionResult =
  | { ok: true; snapshot: ActiveSessionSnapshot | null; finishedId?: string }
  | { ok: false; error: string };
