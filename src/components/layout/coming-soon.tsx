// Emplacement réservé pour les écrans des étapes suivantes.
import { Hourglass } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { t } from "@/lib/i18n";

export function ComingSoon({ step }: { step: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-12 text-center text-muted-foreground">
        <Hourglass className="size-8" />
        <p>{t("common.comingSoon", { step })}</p>
      </CardContent>
    </Card>
  );
}
