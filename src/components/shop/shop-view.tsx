"use client";

// Boutique : solde, jokers de série, couleurs d'accent, puis les objets de profil
// (titres, cadres, effets de fin de session, thèmes de partage).
// Chaque achat est confirmé ; le serveur revérifie tout (prix, badge requis, limite, solde).
import { useState, useTransition } from "react";
import { Check, Lock } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CoinIcon } from "@/components/progression/coin-icon";
import { UserAvatar } from "@/components/profile/user-avatar";
import { RecapEffect } from "@/components/shop/recap-effect";
import { buyItem, equipAccent, equipItem } from "@/lib/actions/shop";
import { badgeById } from "@/lib/domain/progression";
import {
  ACCENTS,
  DEFAULT_ACCENT,
  EFFECTS,
  FRAMES,
  SHARE_THEMES,
  STREAK_FREEZE,
  TITLES,
  shopItem,
  type EquipSlot,
  type ShopItem,
} from "@/lib/domain/shop";
import { safeAction } from "@/lib/safe-action";

type Equipped = { accent: string; title: string | null; frame: string | null; effect: string | null; share: string | null };

export function ShopView({
  balance,
  jokersInStock,
  jokersUsed,
  streak,
  owned,
  badges,
  me,
  equipped,
}: {
  balance: number;
  jokersInStock: number;
  jokersUsed: number;
  streak: number;
  owned: string[];
  badges: string[];
  me: { name: string; avatarUrl: string | null };
  equipped: Equipped;
}) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<ShopItem | null>(null);
  const [preview, setPreview] = useState<{ effect: string; key: number } | null>(null);
  const joker = shopItem(STREAK_FREEZE)!;
  const has = (id: string) => owned.includes(id);

  function buy(item: ShopItem) {
    start(async () => {
      const res = await safeAction(() => buyItem(item.id));
      if (!res) return;
      if (!res.ok) toast.error(res.error);
      else toast.success(`${item.emoji} ${item.name} acheté !`);
    });
  }

  function equipColor(id: string, name: string) {
    start(async () => {
      const res = await safeAction(() => equipAccent(id));
      if (!res) return;
      if (!res.ok) toast.error(res.error);
      else toast.success(`Couleur ${name} appliquée`);
    });
  }

  function equip(slot: EquipSlot, id: string | null, label: string) {
    start(async () => {
      const res = await safeAction(() => equipItem(slot, id));
      if (!res) return;
      if (!res.ok) toast.error(res.error);
      else toast.success(id ? `${label} : c'est fait` : `${label} retiré`);
    });
  }

  /** Bouton(s) d'une ligne : acheter, utiliser, ou retirer (si équipé). */
  function actions(slot: EquipSlot, itemId: string, label: string) {
    const item = shopItem(itemId)!;
    if (equipped[slot] === itemId) {
      return (
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-sm font-medium text-primary">
            <Check className="size-4" /> Utilisé
          </span>
          <Button size="xs" variant="ghost" disabled={pending} onClick={() => equip(slot, null, label)} aria-label={`Retirer ${label}`}>
            Retirer
          </Button>
        </div>
      );
    }
    if (has(itemId)) {
      return (
        <Button size="sm" variant="outline" disabled={pending} onClick={() => equip(slot, itemId, label)} aria-label={`Utiliser ${label}`}>
          Utiliser
        </Button>
      );
    }
    if (item.requiresBadge && !badges.includes(item.requiresBadge)) {
      const badge = badgeById(item.requiresBadge);
      return (
        <span className="flex items-center gap-1 text-right text-xs text-muted-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden /> Badge {badge?.emoji} {badge?.name}
        </span>
      );
    }
    return <BuyButton item={item} balance={balance} disabled={pending} onClick={() => setConfirm(item)} />;
  }

  return (
    <div className="space-y-8">
      <Card className="bg-soft/40">
        <CardContent className="flex items-center justify-between py-4">
          <p className="label-caps">Ton solde</p>
          <p className="flex items-center gap-2 font-serif text-3xl tabular-nums" data-testid="shop-balance">
            {balance}
            <CoinIcon className="size-5" />
          </p>
        </CardContent>
      </Card>

      {/* Jokers de série */}
      <section className="space-y-2">
        <h2 className="label-caps">Protéger ta série</h2>
        <Card>
          <CardContent className="space-y-3 py-4">
            <div className="flex items-start gap-3">
              <span className="text-3xl" aria-hidden>
                {joker.emoji}
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-semibold">{joker.name}</p>
                <p className="text-sm text-muted-foreground">{joker.description}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm" data-testid="jokers-stock">
                En réserve : <strong>{jokersInStock}</strong> / {joker.maxOwned}
                {jokersUsed > 0 && <span className="text-muted-foreground"> · {jokersUsed} déjà utilisé(s)</span>}
              </p>
              <BuyButton
                item={joker}
                balance={balance}
                disabled={pending || jokersInStock >= joker.maxOwned}
                onClick={() => setConfirm(joker)}
              />
            </div>
            {streak > 0 && jokersInStock === 0 && (
              <p className="text-xs text-muted-foreground">Ta série de {streak} jour(s) n&apos;est pas protégée.</p>
            )}
          </CardContent>
        </Card>
      </section>

      {/* Couleurs d'accent */}
      <Section title="Couleur de l'app" testId="shop-accents">
        {ACCENTS.map((a) => {
          const item = shopItem(`accent_${a.id}`);
          const mine = a.id === DEFAULT_ACCENT || has(`accent_${a.id}`);
          return (
            <Row
              key={a.id}
              preview={
                <span className="flex shrink-0 overflow-hidden rounded-full border" aria-hidden>
                  <span className="size-5" style={{ background: a.light.primary }} />
                  <span className="size-5" style={{ background: a.dark.primary }} />
                </span>
              }
              name={a.name}
              sub={a.id === DEFAULT_ACCENT ? "Gratuite" : mine ? "Achetée" : "Permanente"}
            >
              {equipped.accent === a.id ? (
                <span className="flex items-center gap-1 text-sm font-medium text-primary">
                  <Check className="size-4" /> Utilisée
                </span>
              ) : mine ? (
                <Button size="sm" variant="outline" disabled={pending} onClick={() => equipColor(a.id, a.name)}>
                  Utiliser
                </Button>
              ) : (
                item && <BuyButton item={item} balance={balance} disabled={pending} onClick={() => setConfirm(item)} />
              )}
            </Row>
          );
        })}
      </Section>

      {/* Titres */}
      <Section title="Titre de profil" hint="Affiché sous ton nom : profil, classement, fil, défis." testId="shop-titles">
        {TITLES.map((t) => (
          <Row
            key={t.id}
            preview={<span className="w-24 shrink-0 truncate font-serif text-sm text-primary italic">{t.name}</span>}
            name={t.name}
          >
            {actions("title", t.id, `Titre « ${t.name} »`)}
          </Row>
        ))}
      </Section>

      {/* Cadres */}
      <Section title="Cadre d'avatar" testId="shop-frames">
        {FRAMES.map((f) => (
          <Row key={f.id} preview={<UserAvatar name={me.name} url={me.avatarUrl} frame={f.id} className="size-9 text-xs" />} name={f.name}>
            {actions("frame", f.id, `Cadre ${f.name}`)}
          </Row>
        ))}
      </Section>

      {/* Effets de fin de session */}
      <Section title="Effet de fin de session" hint="Joué sur l'écran récapitulatif, à la fin de chaque session." testId="shop-effects">
        {EFFECTS.map((e) => (
          <Row
            key={e.id}
            preview={<span className="w-9 shrink-0 text-center text-2xl" aria-hidden>{e.emoji}</span>}
            name={e.name}
            sub={
              <button
                type="button"
                className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                onClick={() => setPreview((p) => ({ effect: e.id, key: (p?.key ?? 0) + 1 }))}
              >
                Aperçu
              </button>
            }
          >
            {actions("effect", e.id, `Effet ${e.name}`)}
          </Row>
        ))}
      </Section>

      {/* Thèmes de l'image partagée */}
      <Section title="Thème de partage" hint="Les couleurs de l'image que tu partages depuis les Stats." testId="shop-share">
        {SHARE_THEMES.map((th) => {
          const free = th.price === 0;
          return (
            <Row
              key={th.id}
              preview={
                <span className="flex size-9 shrink-0 items-end gap-0.5 rounded-sm border p-1.5" style={{ background: th.background }} aria-hidden>
                  <span className="h-2 flex-1 rounded-[1px]" style={{ background: th.bar }} />
                  <span className="h-4 flex-1 rounded-[1px]" style={{ background: th.accent }} />
                  <span className="h-3 flex-1 rounded-[1px]" style={{ background: th.barOff }} />
                </span>
              }
              name={th.name}
              sub={
                <a
                  href={`/share-image?format=square&theme=${th.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                >
                  Aperçu
                </a>
              }
            >
              {free ? (
                equipped.share === null ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    <Check className="size-4" /> Utilisé
                  </span>
                ) : (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => equip("share", null, "Thème personnalisé")}>
                    Utiliser
                  </Button>
                )
              ) : (
                actions("share", th.id, `Thème de partage ${th.name}`)
              )}
            </Row>
          );
        })}
      </Section>

      <p className="text-center text-xs text-muted-foreground">Bientôt : cadeaux entre amis, réactions spéciales…</p>

      {preview && <RecapEffect effect={preview.effect} playKey={preview.key} />}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm ? `Acheter « ${confirm.name} » ?` : ""}
        description={confirm ? `${confirm.price} pièces seront retirées de ton solde (il te restera ${balance - confirm.price}).` : undefined}
        confirmLabel="Acheter"
        confirmVariant="accent"
        onConfirm={() => confirm && buy(confirm)}
      />
    </div>
  );
}

function Section({ title, hint, testId, children }: { title: string; hint?: string; testId: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="label-caps">{title}</h2>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid={testId}>
        {children}
      </ul>
    </section>
  );
}

function Row({ preview, name, sub, children }: { preview: React.ReactNode; name: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-sm border bg-card p-3">
      {preview}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        {sub && <span className="block text-xs text-muted-foreground">{sub}</span>}
      </span>
      <span className="shrink-0">{children}</span>
    </li>
  );
}

function BuyButton({
  item,
  balance,
  disabled,
  onClick,
}: {
  item: ShopItem;
  balance: number;
  disabled: boolean;
  onClick: () => void;
}) {
  const tooPoor = balance < item.price;
  return (
    <Button
      size="sm"
      variant="accent"
      disabled={disabled || tooPoor}
      onClick={onClick}
      aria-label={`Acheter ${item.name} pour ${item.price} pièces`}
      title={tooPoor ? "Pas assez de pièces" : undefined}
    >
      {item.price}
      <CoinIcon className="size-3.5" />
    </Button>
  );
}
