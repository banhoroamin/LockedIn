// Liste des défis : invitations, en cours, publics de mes amis, terminés.
import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Plus, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/layout/page-header";
import { ChallengeCard } from "@/components/challenges/challenge-card";
import { JoinButtons } from "@/components/challenges/challenge-actions";
import { requireProfile } from "@/lib/auth";
import { getChallengeList } from "@/lib/challenges/queries";
import { settleDueChallenges } from "@/lib/challenges/server";
import { currentDate } from "@/lib/domain/time";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("challenges.title") };

export default async function ChallengesPage() {
  const profile = await requireProfile();
  // Clôture des défis arrivés à échéance, APRÈS l'envoi de la page (ne ralentit pas l'affichage).
  after(() => settleDueChallenges().catch((e) => console.error(e)));
  const list = await getChallengeList(profile.id);
  const now = currentDate().getTime();

  const open = (s: string) => s === "active";
  const invitations = list.filter((c) => open(c.status) && c.myStatus === "invited");
  const mine = list.filter((c) => open(c.status) && c.myStatus === "joined");
  const discover = list.filter((c) => open(c.status) && c.is_public && c.myStatus === null);
  const past = list
    .filter((c) => !open(c.status) && c.myStatus === "joined")
    .sort((a, b) => Date.parse(b.ends_at) - Date.parse(a.ends_at))
    .slice(0, 10);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("challenges.title")}
        action={
          <Button asChild size="sm">
            <Link href="/challenges/new">
              <Plus /> {t("challenges.create")}
            </Link>
          </Button>
        }
      />

      {list.length === 0 && (
        <EmptyState
          icon={Swords}
          title={t("challenges.emptyTitle")}
          text={t("challenges.empty")}
          action={
            <Button asChild>
              <Link href="/challenges/new">
                <Plus /> {t("challenges.create")}
              </Link>
            </Button>
          }
        />
      )}

      {invitations.length > 0 && (
        <Section title={t("challenges.invitations")}>
          {invitations.map((c) => (
            <ChallengeCard key={c.id} c={c} nowMs={now}>
              {c.invitedBy && (
                <p className="mb-2 text-xs text-muted-foreground">
                  {t("challenges.invitedBy", { name: c.invitedBy.display_name || `@${c.invitedBy.handle}` })}
                </p>
              )}
              <JoinButtons id={c.id} stake={c.stake} invited />
            </ChallengeCard>
          ))}
        </Section>
      )}
      {mine.length > 0 && (
        <Section title={t("challenges.active")}>
          {mine.map((c) => (
            <ChallengeCard key={c.id} c={c} nowMs={now} />
          ))}
        </Section>
      )}
      {discover.length > 0 && (
        <Section title={t("challenges.discover")}>
          {discover.map((c) => (
            <ChallengeCard key={c.id} c={c} nowMs={now}>
              <JoinButtons id={c.id} stake={c.stake} invited={false} />
            </ChallengeCard>
          ))}
        </Section>
      )}
      {past.length > 0 && (
        <Section title={t("challenges.past")}>
          {past.map((c) => (
            <ChallengeCard key={c.id} c={c} nowMs={now} />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="label-caps">{title}</h2>
      <ul className="space-y-2">{children}</ul>
    </section>
  );
}
