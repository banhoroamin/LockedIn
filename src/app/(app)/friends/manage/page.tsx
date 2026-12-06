// Gestion des amis : recherche, demandes reçues / envoyées, liste d'amis.
import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/layout/page-header";
import { UserAvatar } from "@/components/profile/user-avatar";
import { FriendActions } from "@/components/friends/friend-actions";
import { FriendSearch } from "@/components/friends/friend-search";
import { RealtimeRefresh } from "@/components/friends/realtime-refresh";
import { requireProfile } from "@/lib/auth";
import { getFriendships, type FriendLink } from "@/lib/friends/queries";
import type { Relation } from "@/lib/domain/friends";
import { EmptyState } from "@/components/feedback/empty-state";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("friends.manageTitle") };

export default async function ManageFriendsPage() {
  const profile = await requireProfile();
  const { friends, incoming, outgoing } = await getFriendships(profile.id);

  return (
    <div className="space-y-6">
      <RealtimeRefresh />
      <PageHeader title={t("friends.manageTitle")} backHref="/friends" />

      <section className="space-y-2">
        <h2 className="label-caps">{t("friends.search")}</h2>
        <FriendSearch />
      </section>

      {incoming.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-caps">{t("friends.incoming")}</h2>
          <PeopleList links={incoming} relation="incoming" />
        </section>
      )}

      <section className="space-y-2">
        <h2 className="label-caps">{t("friends.list", { n: friends.length })}</h2>
        {friends.length === 0 ? (
          <EmptyState compact icon={Users} title={t("friends.listEmpty")} text={t("friends.noFriendsBody")} />
        ) : (
          <PeopleList links={friends} relation="friends" />
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="space-y-2">
          <h2 className="label-caps">{t("friends.outgoing")}</h2>
          <PeopleList links={outgoing} relation="outgoing" />
        </section>
      )}
    </div>
  );
}

function PeopleList({ links, relation }: { links: FriendLink[]; relation: Relation }) {
  return (
    <ul className="space-y-2">
      {links.map((f) => (
        <li key={f.id} className="flex items-center gap-3 rounded-sm border bg-card p-3">
          <Link href={`/u/${f.other.handle}`} className="flex min-w-0 flex-1 items-center gap-3">
            <UserAvatar name={f.other.display_name || f.other.handle} url={f.other.avatar_url} color={f.other.avatar_color} frame={f.other.avatar_frame} />
            <div className="min-w-0">
              <p className="truncate font-medium">{f.other.display_name}</p>
              <p className="truncate text-xs text-muted-foreground">@{f.other.handle}</p>
            </div>
          </Link>
          <FriendActions
            userId={f.other.id}
            name={f.other.display_name || f.other.handle}
            relation={relation}
            friendshipId={f.id}
          />
        </li>
      ))}
    </ul>
  );
}
