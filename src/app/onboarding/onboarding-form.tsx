"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FieldError, ProfileFields } from "@/components/profile/profile-fields";
import { completeOnboarding } from "@/lib/actions/profile";
import { useFormAction } from "@/hooks/use-form-action";
import { t } from "@/lib/i18n";
import type { Profile } from "@/types/database";

export function OnboardingForm({
  profile,
  requiresInvite,
}: {
  profile: Profile;
  requiresInvite: boolean;
}) {
  const { state, pending, onSubmit } = useFormAction(completeOnboarding);

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}

      {requiresInvite && (
        <div className="space-y-2">
          <Label htmlFor="invite_code">{t("onboarding.inviteCode")}</Label>
          <Input
            id="invite_code"
            name="invite_code"
            autoCapitalize="none"
            autoComplete="off"
            required
          />
          <p className="text-xs text-muted-foreground">{t("onboarding.inviteCodeHelp")}</p>
          <FieldError message={state.fieldErrors?.invite_code} />
        </div>
      )}

      <ProfileFields defaults={profile} fieldErrors={state.fieldErrors} detectTimezone />

      <Button type="submit" className="w-full" size="lg" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {t("onboarding.submit")}
      </Button>
    </form>
  );
}
