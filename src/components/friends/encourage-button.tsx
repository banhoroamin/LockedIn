"use client";

// Bouton « Allez ! » : envoie une notification d'encouragement à un ami en session.
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { encourageFriend } from "@/lib/actions/friends";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

export function EncourageButton({ userId, name }: { userId: string; name: string }) {
  const [pending, start] = useTransition();
  const [sent, setSent] = useState(false);
  return (
    <Button
      size="sm"
      variant={sent ? "secondary" : "outline"}
      disabled={pending || sent}
      aria-label={t("friends.encourageLabel", { name })}
      onClick={() =>
        start(async () => {
          const res = await safeAction(() => encourageFriend(userId));
          if (!res) return; // réseau coupé : message déjà affiché
          if (!res.ok) toast.error(t(`friends.errors.${res.error}`));
          else {
            setSent(true);
            toast.success(t("friends.encourageSent", { name }));
          }
        })
      }
    >
      {sent ? "✓" : t("friends.encourage")}
    </Button>
  );
}
