// Page affichée tant que Supabase n'est pas configuré (.env.local vide).
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { t } from "@/lib/i18n";
import { BrandMark } from "@/components/layout/brand-mark";

export default function SetupPage() {
  if (isSupabaseConfigured) redirect("/");
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
      <BrandMark />
      <h1 className="text-2xl font-semibold">{t("setup.title")}</h1>
      <p className="text-muted-foreground">{t("setup.body")}</p>
      <p className="text-sm text-muted-foreground">README.md → « Étape A : Supabase ».</p>
    </main>
  );
}
