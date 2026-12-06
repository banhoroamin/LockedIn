"use client";

// Boutique : solde, jokers de série, couleurs d'accent.
// Chaque achat est confirmé ; le serveur revérifie tout (prix, limite, solde).
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CoinIcon } from "@/components/progression/coin-icon";
import { buyItem, equipAccent } from "@/lib/actions/shop";
import { ACCENTS, DEFAULT_ACCENT, STREAK_FREEZE, shopItem, type ShopItem } from "@/lib/domain/shop";
import { safeAction } from "@/lib/safe-action";

export function ShopView({
  balance,
  jokersInStock,
  jokersUsed,
  streak,
  ownedAccents,
  currentAccent,
}: {
  balance: number;
  jokersInStock: number;
  jokersUsed: number;
  streak: number;
  ownedAccents: string[];
  currentAccent: string;
}) {
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<ShopItem | null>(null);
  const joker = shopItem(STREAK_FREEZE)!;

  function buy(item: ShopItem) {
    start(async () => {
      const res = await safeAction(() => buyItem(item.id));
      if (!res) return;
      if (!res.ok) toast.error(res.error);
      else toast.success(`${item.emoji} ${item.name} acheté !`);
    });
  }

  function equip(id: string, name: string) {
    start(async () => {
      const res = await safeAction(() => equipAccent(id));
      if (!res) return;
      if (!res.ok) toast.error(res.error);
      else toast.success(`Couleur ${name} appliquée`);
    });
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
      <section className="space-y-2">
        <h2 className="label-caps">Couleur de l&apos;app</h2>
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="shop-accents">
          {ACCENTS.map((a) => {
            const item = shopItem(`accent_${a.id}`);
            const owned = a.id === DEFAULT_ACCENT || ownedAccents.includes(a.id);
            const active = currentAccent === a.id;
            return (
              <li key={a.id} className="flex items-center gap-3 rounded-sm border bg-card p-3">
                {/* aperçu : clair à gauche, sombre à droite */}
                <span className="flex shrink-0 overflow-hidden rounded-full border" aria-hidden>
                  <span className="size-5" style={{ background: a.light.primary }} />
                  <span className="size-5" style={{ background: a.dark.primary }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{a.name}</span>
                  <span className="block text-xs text-muted-foreground">
                    {a.id === DEFAULT_ACCENT ? "Gratuite" : owned ? "Achetée" : "Permanente"}
                  </span>
                </span>
                {active ? (
                  <span className="flex items-center gap-1 text-sm font-medium text-primary">
                    <Check className="size-4" /> Utilisée
                  </span>
                ) : owned ? (
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => equip(a.id, a.name)}>
                    Utiliser
                  </Button>
                ) : (
                  item && <BuyButton item={item} balance={balance} disabled={pending} onClick={() => setConfirm(item)} />
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-center text-xs text-muted-foreground">
        Bientôt : titres de profil, cadres d&apos;avatar, cadeaux entre amis…
      </p>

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
