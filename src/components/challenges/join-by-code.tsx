"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { joinByCode } from "@/lib/actions/challenges";
import { t } from "@/lib/i18n";
import { safeAction } from "@/lib/safe-action";

export function JoinByCodeButton({ code, stake }: { code: string; stake: number }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <Button
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await safeAction(() => joinByCode(code));
          if (!res) return; // réseau coupé : message déjà affiché
          if (!res.ok) toast.error(res.error);
          else router.push(`/challenges/${res.id}`);
        })
      }
    >
      {stake > 0 ? t("challenges.joinWithStake", { n: stake }) : t("challenges.join")}
    </Button>
  );
}
