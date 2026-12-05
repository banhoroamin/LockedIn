// Création d'un défi.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ChallengeForm } from "@/components/challenges/challenge-form";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getFriendIds, getUserCards } from "@/lib/friends/queries";
import { addDays, currentDate, localDateKey } from "@/lib/domain/time";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("challenges.create") };

export default async function NewChallengePage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const [friendIds, { data: balance }] = await Promise.all([
    getFriendIds(profile.id),
    supabase.rpc("coin_balance", { p_user: profile.id }),
  ]);
  const cards = await getUserCards(friendIds);
  const friends = [...cards.values()]
    .map((c) => ({ id: c.id, name: c.display_name ? `${c.display_name} (@${c.handle})` : `@${c.handle}` }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const today = localDateKey(currentDate(), profile.timezone);

  return (
    <div>
      <PageHeader title={t("challenges.create")} backHref="/challenges" />
      <ChallengeForm today={today} defaultEnd={addDays(today, 6)} balance={Number(balance ?? 0)} friends={friends} />
    </div>
  );
}
