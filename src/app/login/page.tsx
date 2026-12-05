import type { Metadata } from "next";
import { BrandMark } from "@/components/layout/brand-mark";
import { LoginForm } from "./login-form";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("auth.title") };

export default async function LoginPage({
  searchParams,
}: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : "/";
  const hasError = params.error === "callback";

  return (
    <main className="pt-safe mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 p-6">
      <div className="space-y-3">
        <BrandMark />
        <p className="text-muted-foreground">{t("app.tagline")}</p>
      </div>
      <LoginForm next={next} initialError={hasError ? t("auth.callbackError") : null} />
    </main>
  );
}
