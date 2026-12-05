"use client";

// Boutons d'un défi : rejoindre / refuser / quitter / annuler / inviter / copier le lien.
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Link2, LogOut, UserPlus, X, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  cancelChallenge,
  declineChallenge,
  inviteToChallenge,
  joinChallenge,
  leaveChallenge,
  type ChallengeActionResult,
} from "@/lib/actions/challenges";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

type Friend = { id: string; name: string };

export function useChallengeAction() {
  const [pending, start] = useTransition();
  function run(action: () => Promise<ChallengeActionResult>, success?: string) {
    start(async () => {
      const res = await safeAction(() => action());
      if (!res) return; // réseau coupé : message déjà affiché
      if (!res.ok) toast.error(res.error);
      else if (success) toast.success(success);
    });
  }
  return { pending, run };
}

/** Rejoindre / refuser (liste et page du défi). */
export function JoinButtons({ id, stake, invited }: { id: string; stake: number; invited: boolean }) {
  const { pending, run } = useChallengeAction();
  return (
    <div className="flex gap-2">
      <Button size="sm" disabled={pending} onClick={() => run(() => joinChallenge(id))}>
        <Check /> {stake > 0 ? t("challenges.joinWithStake", { n: stake }) : t("challenges.join")}
      </Button>
      {invited && (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => declineChallenge(id))}>
          <X /> {t("challenges.decline")}
        </Button>
      )}
    </div>
  );
}

export function MemberActions({
  id,
  joinCode,
  isCreator,
  canInvite,
}: {
  id: string;
  joinCode: string;
  isCreator: boolean;
  canInvite: Friend[];
}) {
  const { pending, run } = useChallengeAction();
  const [confirm, setConfirm] = useState<"leave" | "cancel" | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  async function copyLink() {
    const url = `${window.location.origin}/challenges/join/${joinCode}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("challenges.linkCopied"));
    } catch {
      toast.message(url);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canInvite.length > 0 && (
        <Button size="sm" variant="outline" onClick={() => setInviteOpen(true)}>
          <UserPlus /> {t("challenges.inviteFriends")}
        </Button>
      )}
      <Button size="sm" variant="outline" onClick={copyLink}>
        <Link2 /> {t("challenges.copyLink")}
      </Button>
      {isCreator ? (
        <Button size="sm" variant="ghost" className="text-destructive" disabled={pending} onClick={() => setConfirm("cancel")}>
          <XCircle /> {t("challenges.cancel")}
        </Button>
      ) : (
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setConfirm("leave")}>
          <LogOut /> {t("challenges.leave")}
        </Button>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "cancel" ? t("challenges.cancel") : t("challenges.leave")}
        description={confirm === "cancel" ? t("challenges.cancelConfirm") : t("challenges.leaveConfirm")}
        confirmLabel={confirm === "cancel" ? t("challenges.cancel") : t("challenges.leave")}
        onConfirm={() => {
          const action = confirm === "cancel" ? cancelChallenge : leaveChallenge;
          setConfirm(null);
          run(() => action(id));
        }}
      />

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("challenges.invite")}</DialogTitle>
          </DialogHeader>
          <ul className="max-h-72 space-y-1 overflow-y-auto">
            {canInvite.map((f) => (
              <li key={f.id}>
                <label className="flex items-center gap-3 rounded-lg p-2 hover:bg-muted">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={selected.includes(f.id)}
                    onChange={(e) =>
                      setSelected((s) => (e.target.checked ? [...s, f.id] : s.filter((x) => x !== f.id)))
                    }
                  />
                  {f.name}
                </label>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button
              disabled={pending || selected.length === 0}
              onClick={() => {
                setInviteOpen(false);
                run(() => inviteToChallenge(id, selected));
                setSelected([]);
              }}
            >
              {t("challenges.inviteFriends")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
