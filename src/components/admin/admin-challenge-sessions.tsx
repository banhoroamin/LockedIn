"use client";

// Admin : choisir les sessions qui comptent pour un défi (y compris les sessions ajoutées
// à la main, normalement exclues). Visible seulement par l'admin, sur la page du défi.
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { adminSetChallengeSession } from "@/lib/actions/admin";
import { safeAction } from "@/lib/safe-action";

export type AdminSessionItem = {
  id: string;
  who: string;
  label: string; // emoji + activité + date
  duration: string;
  manual: boolean;
  counted: boolean;
};

export function AdminChallengeSessions({
  challengeId,
  items,
  editable,
}: {
  challengeId: string;
  items: AdminSessionItem[];
  editable: boolean;
}) {
  const [, start] = useTransition();
  const [shown, setShown] = useOptimistic(items, (list, change: { id: string; counted: boolean }) =>
    list.map((i) => (i.id === change.id ? { ...i, counted: change.counted } : i)),
  );

  function toggle(item: AdminSessionItem, counted: boolean) {
    start(async () => {
      setShown({ id: item.id, counted });
      const res = await safeAction(() => adminSetChallengeSession(challengeId, item.id, counted));
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(res.error);
      else toast.success(counted ? "Session ajoutée au défi" : "Session retirée du défi");
    });
  }

  return (
    <section className="space-y-2 rounded-sm border border-dashed p-3" data-testid="admin-challenge-sessions">
      <h2 className="label-caps">Admin · sessions comptées</h2>
      <p className="text-xs text-muted-foreground">
        {editable
          ? "Coche une session pour la faire compter (même ajoutée à la main), décoche pour la retirer. Le classement se met à jour tout de suite."
          : "Défi clôturé : les résultats sont définitifs."}
      </p>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune session terminée pendant la période du défi.</p>
      ) : (
        <ul className="space-y-1">
          {shown.map((item) => (
            <li key={item.id}>
              <label className="flex items-center gap-3 rounded-sm border bg-card p-2 text-sm">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-primary"
                  checked={item.counted}
                  disabled={!editable}
                  onChange={(e) => toggle(item, e.target.checked)}
                  aria-label={`${item.who} · ${item.label} · ${item.duration}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.who}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {item.label}
                    {item.manual && " · ✍️ manuelle"}
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">{item.duration}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
