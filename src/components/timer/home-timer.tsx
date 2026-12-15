"use client";

// Sur l'accueil : soit la session en cours, soit le formulaire pour en démarrer une.
import { useState } from "react";
import { ActiveTimer } from "./active-timer";
import { StartForm } from "./start-form";
import type { PomodoroConfig } from "@/lib/domain/timer";
import type { ActiveSessionSnapshot, ActivityLite } from "@/lib/sessions/types";

export function HomeTimer({
  initialSnapshot,
  activities,
  pomodoroDefaults,
  isAdmin = false,
}: {
  initialSnapshot: ActiveSessionSnapshot | null;
  activities: ActivityLite[];
  pomodoroDefaults: PomodoroConfig;
  isAdmin?: boolean;
}) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);

  if (snapshot) {
    // key : repart de zéro si une autre session démarre
    return <ActiveTimer key={snapshot.id} initial={snapshot} onEnded={() => setSnapshot(null)} />;
  }
  return (
    <StartForm
      activities={activities}
      pomodoroDefaults={pomodoroDefaults}
      isAdmin={isAdmin}
      onStarted={(s) => {
        setSnapshot(s);
        window.scrollTo({ top: 0 }); // le chrono apparaît en haut : on y remonte
      }}
    />
  );
}
