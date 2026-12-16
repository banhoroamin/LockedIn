// Affiché IMMÉDIATEMENT pendant le chargement d'une page membre (changement d'onglet…).
// La barre du bas reste en place ; le contenu est remplacé par une silhouette « Papier »
// (intitulé, grand titre, carte, lignes de liste) jusqu'à l'arrivée des données.
// Next.js précharge aussi cet écran pour les liens visibles.
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-7" aria-busy="true" aria-label="Chargement">
      <div className="space-y-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-10 w-56" />
      </div>
      <Skeleton className="h-44 rounded-[1.5rem]" />
      <div className="surface divide-y px-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-3 py-3.5">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-4 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
