"use client";

// Champs du profil, réutilisés par l'onboarding et par la page Paramètres.
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { NativeSelect } from "@/components/ui/native-select";
import { COLOR_PALETTE } from "@/lib/domain/profile";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

type Defaults = Pick<
  Profile,
  | "handle"
  | "display_name"
  | "bio"
  | "timezone"
  | "daily_goal_minutes"
  | "visibility"
  | "avatar_color"
>;

export function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

export function ProfileFields({
  defaults,
  fieldErrors = {},
  detectTimezone = false,
}: {
  defaults: Defaults;
  fieldErrors?: Record<string, string>;
  /** À l'inscription, on pré-remplit avec le fuseau détecté par le navigateur. */
  detectTimezone?: boolean;
}) {
  const [timezones, setTimezones] = useState<string[]>([defaults.timezone]);
  const [timezone, setTimezone] = useState(defaults.timezone);
  const [color, setColor] = useState(defaults.avatar_color);

  // Liste des fuseaux fournie par le navigateur (uniquement côté client).
  useEffect(() => {
    const list = Intl.supportedValuesOf?.("timeZone") ?? [defaults.timezone];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTimezones(list.includes(defaults.timezone) ? list : [defaults.timezone, ...list]);
    if (detectTimezone) {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) setTimezone(detected);
    }
  }, [defaults.timezone, detectTimezone]);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="handle">{t("profile.handle")}</Label>
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
            @
          </span>
          <Input
            id="handle"
            name="handle"
            defaultValue={defaults.handle.startsWith("user_") ? "" : defaults.handle}
            placeholder="pseudo"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="pl-7"
            required
            minLength={3}
            maxLength={20}
          />
        </div>
        <p className="text-xs text-muted-foreground">{t("profile.handleHelp")}</p>
        <FieldError message={fieldErrors.handle} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="display_name">{t("profile.displayName")}</Label>
        <Input
          id="display_name"
          name="display_name"
          defaultValue={defaults.display_name}
          maxLength={40}
          required
        />
        <FieldError message={fieldErrors.display_name} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="bio">{t("profile.bio")}</Label>
        <Textarea
          id="bio"
          name="bio"
          defaultValue={defaults.bio}
          maxLength={160}
          rows={2}
          placeholder={t("profile.bioPlaceholder")}
        />
      </div>

      <div className="space-y-2">
        <Label>{t("profile.avatarColor")}</Label>
        <input type="hidden" name="avatar_color" value={color} />
        <div className="flex flex-wrap gap-2">
          {COLOR_PALETTE.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={c}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className={cn(
                "size-8 rounded-full ring-offset-2 ring-offset-background transition",
                color === c && "ring-2 ring-foreground",
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="timezone">{t("profile.timezone")}</Label>
          <NativeSelect
            id="timezone"
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll("_", " ")}
              </option>
            ))}
          </NativeSelect>
          <FieldError message={fieldErrors.timezone} />
        </div>

        <div className="space-y-2">
          <Label htmlFor="daily_goal_minutes">{t("profile.dailyGoal")}</Label>
          <Input
            id="daily_goal_minutes"
            name="daily_goal_minutes"
            type="number"
            inputMode="numeric"
            min={10}
            max={1440}
            step={5}
            defaultValue={defaults.daily_goal_minutes}
            required
          />
          <p className="text-xs text-muted-foreground">{t("profile.dailyGoalHelp")}</p>
          <FieldError message={fieldErrors.daily_goal_minutes} />
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="visibility">{t("profile.visibility")}</Label>
        <NativeSelect id="visibility" name="visibility" defaultValue={defaults.visibility}>
          <option value="friends">{t("profile.visibilityFriends")}</option>
          <option value="public">{t("profile.visibilityPublic")}</option>
        </NativeSelect>
      </div>
    </div>
  );
}
