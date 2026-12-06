// Titre de profil acheté en boutique (« Lève-tôt », « Inarrêtable »…), affiché sous le nom.
import { titleName } from "@/lib/domain/shop";
import { cn } from "@/lib/utils";

export function ProfileTitle({ title, className }: { title: string | null | undefined; className?: string }) {
  const name = titleName(title);
  if (!name) return null;
  return (
    <span className={cn("font-serif text-xs text-primary italic", className)} data-testid="profile-title">
      {name}
    </span>
  );
}
