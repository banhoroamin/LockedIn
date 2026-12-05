// Affiché IMMÉDIATEMENT pendant le chargement d'une page membre (changement d'onglet…).
// La barre du bas reste en place ; le contenu est remplacé par des blocs gris animés
// jusqu'à l'arrivée des données. Next.js précharge aussi cet écran pour les liens visibles.
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Chargement">
      <Skeleton className="h-8 w-40" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </div>
      <Skeleton className="h-48" />
      <Skeleton className="h-24" />
    </div>
  );
}
