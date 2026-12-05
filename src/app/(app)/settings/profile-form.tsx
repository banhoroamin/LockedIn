"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ProfileFields } from "@/components/profile/profile-fields";
import { updateProfile } from "@/lib/actions/profile";
import { useFormAction } from "@/hooks/use-form-action";
import { t } from "@/lib/i18n";
import type { Profile } from "@/types/database";

export function ProfileForm({ profile }: { profile: Profile }) {
  const { state, pending, onSubmit } = useFormAction(updateProfile);

  // Petit message de confirmation quand l'enregistrement réussit.
  useEffect(() => {
    if (state.ok) toast.success(t("common.saved"));
  }, [state]);

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {state.error && (
        <Alert variant="destructive">
          <AlertDescription>{state.error}</AlertDescription>
        </Alert>
      )}
      <ProfileFields defaults={profile} fieldErrors={state.fieldErrors} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {pending ? t("common.saving") : t("common.save")}
      </Button>
    </form>
  );
}
