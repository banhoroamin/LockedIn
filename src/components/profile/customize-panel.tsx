"use client";

// Personnalisation depuis le profil : changer d'un geste les objets déjà achetés en boutique
// (couleur, titre, cadre, effet de fin de session, thème de partage).
// Les achats, eux, restent dans la boutique. Le serveur revérifie que l'objet est bien à moi.
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Palette, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/feedback/empty-state";
import { UserAvatar } from "@/components/profile/user-avatar";
import { RecapEffect } from "@/components/shop/recap-effect";
import { equipAccent, equipItem } from "@/lib/actions/shop";
import { ACCENTS, DEFAULT_ACCENT, EFFECTS, FRAMES, SHARE_THEMES, TITLES, type EquipSlot } from "@/lib/domain/shop";
import { safeAction } from "@/lib/safe-action";
import { cn } from "@/lib/utils";

export type Equipped = { accent: string; title: string | null; frame: string | null; effect: string | null; share: string | null };

type Option = { id: string | null; label: string; preview?: React.ReactNode };

export function CustomizePanel({
  owned,
  equipped: initial,
  me,
}: {
  owned: string[];
  equipped: Equipped;
  me: { name: string; avatarUrl: string | null };
}) {
  const [equipped, setEquipped] = useState(initial);
  const [pending, start] = useTransition();
  const [preview, setPreview] = useState<{ effect: string; key: number } | null>(null);
  const has = (id: string) => owned.includes(id);

  const none: Option = { id: null, label: "Aucun" };
  const rows: { key: keyof Equipped; label: string; options: Option[] }[] = [
    {
      key: "accent",
      label: "Couleur de l'app",
      options: ACCENTS.filter((a) => a.id === DEFAULT_ACCENT || has(`accent_${a.id}`)).map((a) => ({
        id: a.id,
        label: a.name,
        preview: (
          <span className="flex overflow-hidden rounded-full border" aria-hidden>
            <span className="size-3" style={{ background: a.light.primary }} />
            <span className="size-3" style={{ background: a.dark.primary }} />
          </span>
        ),
      })),
    },
    { key: "title", label: "Titre", options: [none, ...TITLES.filter((x) => has(x.id)).map((x) => ({ id: x.id, label: x.name }))] },
    {
      key: "frame",
      label: "Cadre d'avatar",
      options: [
        none,
        ...FRAMES.filter((x) => has(x.id)).map((x) => ({
          id: x.id,
          label: x.name,
          preview: <UserAvatar name={me.name} url={me.avatarUrl} frame={x.id} className="size-5 text-[8px]" />,
        })),
      ],
    },
    {
      key: "effect",
      label: "Effet de fin de session",
      options: [none, ...EFFECTS.filter((x) => has(x.id)).map((x) => ({ id: x.id, label: x.name, preview: <span aria-hidden>{x.emoji}</span> }))],
    },
    {
      key: "share",
      label: "Thème de partage",
      // « Encre », le thème gratuit, correspond à « aucun thème choisi » (null).
      options: SHARE_THEMES.filter((x) => x.price === 0 || has(x.id)).map((x) => ({
        id: x.price === 0 ? null : x.id,
        label: x.name,
        preview: <span className="size-3 rounded-full border" style={{ background: x.background }} aria-hidden />,
      })),
    },
  ];
  // On n'affiche que les lignes où il y a vraiment un choix (au moins un objet acheté).
  const visible = rows.filter((r) => r.options.length > 1);

  function choose(key: keyof Equipped, option: Option) {
    const before = equipped;
    if (before[key] === option.id) return;
    setEquipped({ ...before, [key]: option.id }); // affichage immédiat (optimiste)
    if (key === "effect" && option.id) setPreview((p) => ({ effect: option.id!, key: (p?.key ?? 0) + 1 }));
    start(async () => {
      const res = await safeAction(() => (key === "accent" ? equipAccent(option.id!) : equipItem(key as EquipSlot, option.id)));
      if (!res || !res.ok) {
        setEquipped(before); // on revient en arrière
        if (res && !res.ok) toast.error(res.error);
      }
    });
  }

  return (
    <section className="space-y-2" data-testid="customize-panel">
      <div className="flex items-center justify-between">
        <h2 className="label-caps">Personnalisation</h2>
        <Link href="/shop" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Boutique
        </Link>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          compact
          icon={Palette}
          title="Rien à personnaliser pour l'instant"
          text="Les couleurs, titres, cadres et effets achetés en boutique se changent ici."
          action={
            <Button asChild variant="accent" size="sm">
              <Link href="/shop">
                <ShoppingBag /> Voir la boutique
              </Link>
            </Button>
          }
        />
      ) : (
        <Card>
          <CardContent className="space-y-4 py-4">
            {visible.map((row) => (
              <div key={row.key} className="space-y-2">
                <p id={`custom-${row.key}`} className="text-sm font-medium">
                  {row.label}
                </p>
                <div role="group" aria-labelledby={`custom-${row.key}`} className="flex flex-wrap gap-2">
                  {row.options.map((o) => {
                    const active = equipped[row.key] === o.id;
                    return (
                      <button
                        key={o.id ?? "none"}
                        type="button"
                        aria-pressed={active}
                        disabled={pending && !active}
                        onClick={() => choose(row.key, o)}
                        className={cn(
                          "flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                          active ? "border-primary bg-soft font-semibold text-foreground" : "hover:border-foreground",
                        )}
                      >
                        {active ? <Check className="size-3.5 text-primary" aria-hidden /> : o.preview}
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {preview && <RecapEffect effect={preview.effect} playKey={preview.key} />}
    </section>
  );
}
