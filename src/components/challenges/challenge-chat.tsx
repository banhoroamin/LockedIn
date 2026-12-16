"use client";

// Discussion du défi : messages texte (mis à jour en direct par RealtimeRefresh).
import { useOptimistic, useRef, useTransition } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendChallengeMessage } from "@/lib/actions/challenges";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

export type ChatMessage = { id: string; userId: string; name: string; body: string; time: string; mine: boolean };

export function ChallengeChat({
  id,
  messages,
  canWrite,
  isMember,
}: {
  id: string;
  messages: ChatMessage[];
  canWrite: boolean;
  isMember: boolean; // participant d'un défi terminé : lecture seule, sans message d'aide
}) {
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);
  // Le message s'affiche tout de suite, avant la réponse du serveur.
  const [shown, addShown] = useOptimistic(messages, (list, m: ChatMessage) => [...list, m]);

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const body = inputRef.current?.value.trim() ?? "";
    if (!body) return;
    inputRef.current!.value = "";
    start(async () => {
      addShown({ id: `tmp-${Date.now()}`, userId: "", name: t("challenges.you"), body, time: "", mine: true });
      const res = await safeAction(() => sendChallengeMessage(id, body));
      // échec : on remet le texte dans le champ pour ne pas le perdre
      if (!res?.ok && inputRef.current && !inputRef.current.value) inputRef.current.value = body;
      if (res && !res.ok) toast.error(res.error);
    });
  }

  return (
    <section className="space-y-2">
      <h2 className="label-caps">{t("challenges.chat")}</h2>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("challenges.chatEmpty")}</p>
      ) : (
        <ul className="space-y-2" aria-live="polite">
          {shown.map((m) => (
            <li key={m.id} className={m.mine ? "flex justify-end" : "flex"} data-testid="chat-message">
              <div
                className={`max-w-[80%] rounded-[1.25rem] px-3.5 py-2 text-sm ${
                  m.mine ? "rounded-br-[0.3rem] bg-foreground text-background" : "surface rounded-bl-[0.3rem]"
                }`}
              >
                {!m.mine && <p className="text-xs font-medium text-muted-foreground">{m.name}</p>}
                <p className="whitespace-pre-wrap break-words">{m.body}</p>
                {m.time && (
                  // pas d'opacité sur du texte (contraste) : couleur « douce » adaptée au fond de la bulle
                  <p className={`text-[10px] ${m.mine ? "text-background/80" : "text-muted-foreground"}`}>{m.time}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canWrite ? (
        <form onSubmit={onSubmit} className="flex gap-2">
          <Input ref={inputRef} maxLength={500} placeholder={t("challenges.chatPlaceholder")} aria-label={t("challenges.chatPlaceholder")} />
          <Button type="submit" size="icon" className="size-11" disabled={pending} aria-label={t("challenges.send")}>
            <Send />
          </Button>
        </form>
      ) : (
        !isMember && <p className="text-xs text-muted-foreground">{t("challenges.chatMembersOnly")}</p>
      )}
    </section>
  );
}
