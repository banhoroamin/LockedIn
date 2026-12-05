"use client";

// Récapitulatif : cases à cocher « compter cette session pour ce défi » (cochées par défaut).
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { setSessionChallenge } from "@/lib/actions/challenges";
import type { ChallengeType } from "@/lib/domain/challenges";
import { t } from "@/lib/i18n";
import { TYPE_EMOJI } from "./format";
import { safeAction } from "@/lib/safe-action";

type Item = { id: string; name: string; type: ChallengeType; active: boolean; counted: boolean };

export function RecapChallenges({ sessionId, items }: { sessionId: string; items: Item[] }) {
  const [, start] = useTransition();
  const [shown, setShown] = useOptimistic(items, (list, change: { id: string; counted: boolean }) =>
    list.map((i) => (i.id === change.id ? { ...i, counted: change.counted } : i)),
  );

  function toggle(item: Item, counted: boolean) {
    start(async () => {
      setShown({ id: item.id, counted });
      const res = await safeAction(() => setSessionChallenge(sessionId, item.id, counted));
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(res.error);
    });
  }

  return (
    <section className="space-y-2" data-testid="recap-challenges">
      <h2 className="font-semibold">{t("challenges.recapTitle")}</h2>
      <ul className="space-y-1">
        {shown.map((item) => (
          <li key={item.id}>
            <label className="flex items-center gap-3 rounded-xl border bg-card p-3">
              <input
                type="checkbox"
                className="size-5 accent-primary"
                checked={item.counted}
                disabled={!item.active}
                onChange={(e) => toggle(item, e.target.checked)}
              />
              <span aria-hidden>{TYPE_EMOJI[item.type]}</span>
              <span className="flex-1 text-sm font-medium">{item.name}</span>
              {!item.active && <span className="text-xs text-muted-foreground">{t("challenges.finished")}</span>}
            </label>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{t("challenges.recapHelp")}</p>
    </section>
  );
}
