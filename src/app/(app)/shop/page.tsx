// Boutique : dépenser ses pièces (jokers de série, couleurs, titres, cadres, effets, thèmes de partage).
// Feuille de route des prochains objets : docs/boutique.md.
import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";
import { ShopView } from "@/components/shop/shop-view";
import { requireProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getStreak } from "@/lib/progression/server";
import { currentDate } from "@/lib/domain/time";
import { STREAK_FREEZE } from "@/lib/domain/shop";

export const metadata: Metadata = { title: "Boutique" };

export default async function ShopPage() {
  const profile = await requireProfile();
  const db = await createClient();
  // La série en premier : elle utilise un joker si un jour vient d'être raté.
  const streak = await getStreak(db, profile, currentDate());
  const [{ data: balance }, { data: items }, { data: badges }] = await Promise.all([
    db.rpc("coin_balance", { p_user: profile.id }),
    db.from("user_items").select("item_id, used_on").eq("user_id", profile.id),
    db.from("user_badges").select("badge_id").eq("user_id", profile.id),
  ]);
  const rows = items ?? [];
  const jokers = rows.filter((r) => r.item_id === STREAK_FREEZE);

  return (
    <div className="space-y-6">
      <PageHeader title="Boutique" subtitle="Dépense tes pièces gagnées en te concentrant." backHref="/profile" />
      <ShopView
        balance={Number(balance ?? 0)}
        jokersInStock={jokers.filter((j) => !j.used_on).length}
        jokersUsed={jokers.filter((j) => j.used_on).length}
        streak={streak.current}
        owned={[...new Set(rows.filter((r) => r.item_id !== STREAK_FREEZE).map((r) => r.item_id))]}
        badges={(badges ?? []).map((b) => b.badge_id)}
        me={{ name: profile.display_name || profile.handle, avatarUrl: profile.avatar_url }}
        equipped={{
          accent: profile.accent,
          title: profile.title,
          frame: profile.avatar_frame,
          effect: profile.recap_effect,
          share: profile.share_theme,
        }}
      />
    </div>
  );
}
