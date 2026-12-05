"use client";

// Boutons d'action selon ma relation avec quelqu'un :
// aucune → « Ajouter » · demande reçue → « Accepter / Refuser »
// demande envoyée → « Annuler la demande » · amis → « Retirer » (avec confirmation).
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, UserMinus, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  acceptFriendRequest,
  deleteFriendship,
  sendFriendRequest,
  type FriendActionResult,
} from "@/lib/actions/friends";
import type { Relation } from "@/lib/domain/friends";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

export function FriendActions({
  userId,
  name,
  relation,
  friendshipId,
  onChange,
}: {
  userId: string;
  name: string;
  relation: Relation;
  friendshipId?: string | null;
  /** Appelé après une action réussie (ex. : mettre à jour une liste de recherche). */
  onChange?: (relation: Relation) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);

  function run(action: () => Promise<FriendActionResult>, next: Relation) {
    startTransition(async () => {
      const res = await safeAction(() => action());
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) {
        toast.error(t(`friends.errors.${res.error}`));
        return;
      }
      // Pas de router.refresh() : l'action serveur renvoie déjà la page recalculée (revalidatePath).
      onChange?.(next);
    });
  }

  if (relation === "none") {
    return (
      <Button size="sm" disabled={pending} onClick={() => run(() => sendFriendRequest(userId), "outgoing")}>
        <UserPlus /> {t("friends.add")}
      </Button>
    );
  }

  if (relation === "incoming" && friendshipId) {
    return (
      <div className="flex gap-1.5">
        <Button size="sm" disabled={pending} onClick={() => run(() => acceptFriendRequest(friendshipId), "friends")}>
          <Check /> {t("friends.accept")}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={pending}
          aria-label={t("friends.decline")}
          onClick={() => run(() => deleteFriendship(friendshipId), "none")}
        >
          <X />
        </Button>
      </div>
    );
  }

  if (relation === "outgoing") {
    return friendshipId ? (
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => deleteFriendship(friendshipId), "none")}>
        {t("friends.cancel")}
      </Button>
    ) : (
      <span className="text-xs text-muted-foreground">{t("friends.requested")}</span>
    );
  }

  if (relation === "friends" && friendshipId) {
    return (
      <>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirmOpen(true)}>
          <UserMinus /> {t("friends.remove")}
        </Button>
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={t("friends.removeConfirm", { name })}
          description={t("friends.removeConfirmBody")}
          confirmLabel={t("friends.remove")}
          onConfirm={() => {
            setConfirmOpen(false);
            run(() => deleteFriendship(friendshipId), "none");
          }}
        />
      </>
    );
  }

  return <span className="text-xs text-muted-foreground">{t("friends.isFriend")}</span>;
}
