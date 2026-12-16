// Lien d'invitation à un défi : /challenges/join/<code>
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/layout/page-header";
import { JoinByCodeButton } from "@/components/challenges/join-by-code";
import { TypeToken } from "@/components/challenges/type-icon";
import { dateRange, targetLabel } from "@/components/challenges/format";
import { requireProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { getChallengeByCode } from "@/lib/challenges/queries";
import type { ChallengeType } from "@/lib/domain/challenges";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("challenges.joinTitle") };

export default async function JoinChallengePage({ params }: PageProps<"/challenges/join/[code]">) {
  const { code } = await params;
  const profile = await requireProfile();
  if (!/^[a-f0-9]{10}$/.test(code)) notFound();
  const c = await getChallengeByCode(code);
  if (!c) notFound();
  // Déjà inscrit : direction la page du défi.
  const { data: mine } = await createAdminClient()
    .from("challenge_participants")
    .select("status")
    .eq("challenge_id", c.id)
    .eq("user_id", profile.id)
    .maybeSingle();
  if (mine?.status === "joined") redirect(`/challenges/${c.id}`);
  const type = c.type as ChallengeType;

  return (
    <div className="space-y-6">
      <PageHeader title={t("challenges.joinTitle")} backHref="/challenges" />
      <Card>
        <CardContent className="space-y-3 text-center">
          <TypeToken type={type} className="mx-auto size-14" />
          <h2 className="text-xl font-bold">{c.name}</h2>
          <p className="text-sm text-muted-foreground">
            {t(`challenges.types.${type}`)} · {targetLabel(type, c.target_seconds)}
            <br />
            {dateRange(c.starts_at, c.ends_at, c.timezone)}
          </p>
          {c.status === "active" ? (
            <JoinByCodeButton code={code} stake={c.stake} />
          ) : (
            <p className="text-sm">{t("challenges.errors.closed")}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
