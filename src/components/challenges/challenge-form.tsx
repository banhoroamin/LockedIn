"use client";

// Formulaire de création d'un défi.
import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createChallenge } from "@/lib/actions/challenges";
import { CHALLENGE_TYPES, type ChallengeType } from "@/lib/domain/challenges";
import { daysBetween } from "@/lib/domain/stats";
import { addDays } from "@/lib/domain/time";
import { useFormAction } from "@/hooks/use-form-action";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { TypeIcon } from "./type-icon";

const CATEGORIES = ["study", "work", "reading", "sport", "code", "creative", "other"] as const;

export function ChallengeForm({
  today,
  defaultEnd,
  balance,
  friends,
}: {
  today: string;
  defaultEnd: string;
  balance: number;
  friends: { id: string; name: string }[];
}) {
  const { state, pending, onSubmit } = useFormAction(createChallenge);
  const [type, setType] = useState<ChallengeType>("race");
  const daily = type === "streak";
  // Dates liées : quand on décale le début, la fin se décale d'autant (même durée),
  // sinon la fin pouvait se retrouver AVANT le début et le serveur refusait le défi.
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(defaultEnd);

  function changeStart(value: string) {
    if (!value) return setStart(value); // champ vidé : on laisse faire (« required » bloquera)
    if (start && end) setEnd(addDays(value, Math.max(0, daysBetween(start, end))));
    else if (!end || end < value) setEnd(value);
    setStart(value);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {CHALLENGE_TYPES.map((v) => (
            <label
              key={v}
              className={cn(
                "flex cursor-pointer flex-col gap-1 surface p-3 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                type === v ? "border-primary bg-primary/10" : "",
              )}
            >
              <input type="radio" name="type" value={v} checked={type === v} onChange={() => setType(v)} className="sr-only" />
              <span className="flex items-center gap-2 font-medium">
                <TypeIcon type={v} /> {t(`challenges.types.${v}`)}
              </span>
              <span className="text-xs text-muted-foreground">{t(`challenges.typeHelp.${v}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="name">{t("challenges.name")}</Label>
        <Input id="name" name="name" required minLength={2} maxLength={60} placeholder={t("challenges.namePlaceholder")} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="target">{daily ? t("challenges.targetDaily") : t("challenges.targetHours")}</Label>
        <Input
          key={daily ? "daily" : "total"}
          id="target"
          name="target"
          type="number"
          inputMode="numeric"
          min={1}
          max={daily ? 720 : 1000}
          defaultValue={daily ? 30 : 10}
          required
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="start_date">{t("challenges.startDate")}</Label>
          <Input
            id="start_date"
            name="start_date"
            type="date"
            min={today}
            value={start}
            onChange={(e) => changeStart(e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="end_date">{t("challenges.endDate")}</Label>
          <Input
            id="end_date"
            name="end_date"
            type="date"
            min={start || today}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
            required
          />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("challenges.categories")}</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <label key={c} className="flex items-center gap-1.5 surface rounded-full px-3 py-1.5 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-[:checked]:border-primary has-[:checked]:bg-primary/10">
              <input type="checkbox" name="categories" value={c} className="sr-only" />
              {t(`activities.categories.${c}`)}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{t("challenges.categoriesHelp")}</p>
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="stake">{t("challenges.stake")}</Label>
        <Input id="stake" name="stake" type="number" inputMode="numeric" min={0} max={Math.min(10000, balance)} defaultValue={0} />
        <p className="text-xs text-muted-foreground">{t("challenges.stakeHelp", { n: balance })}</p>
      </div>

      <label className="flex items-start gap-3">
        <input type="checkbox" name="is_public" className="mt-1 size-4 accent-primary" />
        <span>
          <span className="text-sm font-medium">{t("challenges.isPublic")}</span>
          <span className="block text-xs text-muted-foreground">{t("challenges.isPublicHelp")}</span>
        </span>
      </label>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("challenges.invite")}</legend>
        {friends.length === 0 ? (
          <p className="text-xs text-muted-foreground">{t("challenges.noFriends")}</p>
        ) : (
          <ul className="space-y-1">
            {friends.map((f) => (
              <li key={f.id}>
                <label className="flex items-center gap-3 surface p-2 text-sm">
                  <input type="checkbox" name="invite" value={f.id} className="size-4 accent-primary" />
                  {f.name}
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>

      <div className="space-y-2">
        <Label htmlFor="description">{t("challenges.description")}</Label>
        <Textarea id="description" name="description" maxLength={280} rows={2} />
      </div>

      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t("challenges.submit")}
      </Button>
    </form>
  );
}
