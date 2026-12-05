"use client";

// Barre de réactions sous une session du fil.
// - Session d'un ami : les 5 emojis sont cliquables (j'ajoute / je retire le mien).
// - Ma session : on affiche seulement ce que mes amis ont mis.
// L'affichage change tout de suite (« optimiste »), puis le serveur confirme.
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { toggleReaction } from "@/lib/actions/friends";
import { REACTION_EMOJIS, type ReactionSummary } from "@/lib/domain/friends";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { safeAction } from "@/lib/safe-action";

export function ReactionBar({
  sessionId,
  summary,
  canReact,
}: {
  sessionId: string;
  summary: ReactionSummary[];
  canReact: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [optimistic, applyToggle] = useOptimistic(summary, (state, emoji: string) => {
    const current = state.find((r) => r.emoji === emoji);
    const others = state.filter((r) => r.emoji !== emoji);
    if (current?.mine) {
      return current.count > 1 ? [...others, { ...current, count: current.count - 1, mine: false }] : others;
    }
    return [...others, { emoji: emoji as ReactionSummary["emoji"], count: (current?.count ?? 0) + 1, mine: true }];
  });

  const byEmoji = new Map(optimistic.map((r) => [r.emoji, r]));
  const shown = canReact ? REACTION_EMOJIS : REACTION_EMOJIS.filter((e) => byEmoji.has(e));
  if (shown.length === 0) return null;

  function onClick(emoji: string) {
    startTransition(async () => {
      applyToggle(emoji);
      const res = await safeAction(() => toggleReaction(sessionId, emoji));
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(t(`friends.errors.${res.error}`));
    });
  }

  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((emoji) => {
        const r = byEmoji.get(emoji);
        const content = (
          <>
            <span>{emoji}</span>
            {r && <span className="tabular-nums">{r.count}</span>}
          </>
        );
        const cls = cn(
          "inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs transition-colors",
          r?.mine ? "border-primary bg-primary/15 text-foreground" : "text-muted-foreground",
          !r && canReact && "opacity-60 hover:opacity-100",
        );
        return canReact ? (
          <button
            key={emoji}
            type="button"
            disabled={pending}
            aria-pressed={Boolean(r?.mine)}
            aria-label={t("friends.react", { emoji })}
            onClick={() => onClick(emoji)}
            className={cn(cls, "hover:bg-muted")}
          >
            {content}
          </button>
        ) : (
          <span key={emoji} className={cls}>
            {content}
          </span>
        );
      })}
    </div>
  );
}
