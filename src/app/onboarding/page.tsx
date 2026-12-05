// Dernière étape de l'inscription : code d'invitation + choix du pseudo et des préférences.
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth";
import { BrandMark } from "@/components/layout/brand-mark";
import { OnboardingForm } from "./onboarding-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("onboarding.title") };

export default async function OnboardingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  if (profile.is_activated) redirect("/");

  const requiresInvite = Boolean((process.env.INVITE_CODE ?? "").trim());

  return (
    <main className="pt-safe mx-auto w-full max-w-md flex-1 space-y-6 p-6">
      <BrandMark />
      <div>
        <h1 className="text-2xl font-semibold">{t("onboarding.title")}</h1>
        <p className="mt-1 text-muted-foreground">{t("onboarding.subtitle")}</p>
      </div>
      <OnboardingForm profile={profile} requiresInvite={requiresInvite} />
    </main>
  );
}
