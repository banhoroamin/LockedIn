"use client";

// Choix du thème : sombre (par défaut), clair ou celui du système.
import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { value: "dark", label: t("settings.themeDark"), icon: Moon },
  { value: "light", label: t("settings.themeLight"), icon: Sun },
  { value: "system", label: t("settings.themeSystem"), icon: Monitor },
];

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();
  // Le thème n'est connu qu'une fois dans le navigateur : on évite un affichage incohérent.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);

  return (
    <div role="radiogroup" className="grid grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = mounted && theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setTheme(value)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-lg border p-3 text-sm transition-colors hover:bg-muted",
              active && "border-primary bg-primary/10 text-primary",
            )}
          >
            <Icon className="size-5" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
