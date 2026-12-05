"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { adminDeleteUser, adminModerateMessage } from "@/lib/actions/admin";
import { safeAction } from "@/lib/safe-action";

export function DeleteUserButton({ userId, handle }: { userId: string; handle: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <>
      <Button size="icon" variant="ghost" className="text-destructive" aria-label={`Supprimer @${handle}`} disabled={pending} onClick={() => setOpen(true)}>
        <Trash2 />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={`Supprimer @${handle} ?`}
        description="Le compte et TOUTES ses données (sessions, amis, défis, pièces) seront supprimés définitivement. Impossible d'annuler."
        confirmLabel="Supprimer définitivement"
        onConfirm={() => {
          setOpen(false);
          start(async () => {
            const res = await safeAction(() => adminDeleteUser(userId));
            if (!res) return; // réseau coupé : message déjà affiché
            if (!res.ok) toast.error(res.error);
            else toast.success(`@${handle} supprimé`);
          });
        }}
      />
    </>
  );
}

export function ModerateButton({ messageId, hidden }: { messageId: string; hidden: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant="ghost"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await safeAction(() => adminModerateMessage(messageId, !hidden));
          if (!res) return; // réseau coupé : message déjà affiché
          if (!res.ok) toast.error(res.error);
        })
      }
    >
      {hidden ? <Eye /> : <EyeOff />} {hidden ? "Réafficher" : "Masquer"}
    </Button>
  );
}
