"use server";

// Boutique : acheter un objet, choisir sa couleur d'accent, équiper un titre, un cadre,
// un effet de fin de session ou un thème de partage.
// Les prix viennent du catalogue côté serveur (src/lib/domain/shop.ts), jamais du navigateur.
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCurrentProfile } from "@/lib/auth";
import { DEFAULT_ACCENT, EQUIP_COLUMN, accentById, shopItem, type EquipSlot } from "@/lib/domain/shop";
import { badgeById } from "@/lib/domain/progression";

type Result = { ok: true } | { ok: false; error: string };

export async function buyItem(itemId: string): Promise<Result> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Connecte-toi d'abord." };
  const item = shopItem(itemId);
  if (!item) return { ok: false, error: "Objet introuvable." };
  if (item.requiresBadge) {
    const { data: badge } = await createAdminClient()
      .from("user_badges")
      .select("badge_id")
      .eq("user_id", profile.id)
      .eq("badge_id", item.requiresBadge)
      .maybeSingle();
    if (!badge) return { ok: false, error: `Il faut d'abord le badge « ${badgeById(item.requiresBadge)?.name ?? item.requiresBadge} ».` };
  }

  // Tout se joue dans une seule fonction SQL (verrou, limite, solde, dépense, objet).
  const { data, error } = await createAdminClient().rpc("shop_buy", {
    p_user: profile.id,
    p_item: item.id,
    p_price: item.price,
    p_max_owned: item.maxOwned,
  });
  if (error) {
    console.error(error);
    return { ok: false, error: "L'achat n'a pas pu aboutir. Réessaie." };
  }
  if (data === "insufficient") return { ok: false, error: "Pas assez de pièces." };
  if (data === "max_owned") {
    return { ok: false, error: item.maxOwned > 1 ? `Tu en as déjà ${item.maxOwned} en réserve.` : "Tu l'as déjà." };
  }
  revalidatePath("/shop");
  revalidatePath("/");
  return { ok: true };
}

export async function equipAccent(accentId: string): Promise<Result> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Connecte-toi d'abord." };
  const accent = accentById(accentId);
  if (accent.id !== accentId) return { ok: false, error: "Couleur introuvable." };

  const db = createAdminClient();
  if (accent.id !== DEFAULT_ACCENT) {
    const { data: owned } = await db
      .from("user_items")
      .select("id")
      .eq("user_id", profile.id)
      .eq("item_id", `accent_${accent.id}`)
      .limit(1);
    if (!owned || owned.length === 0) return { ok: false, error: "Achète d'abord cette couleur." };
  }
  const { error } = await db.from("profiles").update({ accent: accent.id }).eq("id", profile.id);
  if (error) return { ok: false, error: error.message };
  // La couleur s'applique à toutes les pages (mise en page commune).
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Équipe un objet acheté (titre, cadre, effet, thème de partage), ou l'enlève avec `null`. */
export async function equipItem(slot: EquipSlot, itemId: string | null): Promise<Result> {
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: "Connecte-toi d'abord." };
  if (!Object.hasOwn(EQUIP_COLUMN, slot)) return { ok: false, error: "Emplacement inconnu." };

  const db = createAdminClient();
  if (itemId !== null) {
    const item = shopItem(itemId);
    if (!item || item.kind !== slot) return { ok: false, error: "Objet introuvable." };
    const { data: owned } = await db.from("user_items").select("id").eq("user_id", profile.id).eq("item_id", itemId).limit(1);
    if (!owned || owned.length === 0) return { ok: false, error: "Achète d'abord cet objet." };
  }
  const column = EQUIP_COLUMN[slot];
  const patch: Partial<Record<typeof column, string | null>> = { [column]: itemId };
  const { error } = await db.from("profiles").update(patch).eq("id", profile.id);
  if (error) return { ok: false, error: error.message };
  // Titre et cadre apparaissent sur beaucoup de pages.
  revalidatePath("/", "layout");
  return { ok: true };
}
