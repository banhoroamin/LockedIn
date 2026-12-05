// Adresse inconnue (hors pages membres) : page 404 de toute l'app.
import { NotFoundView } from "@/components/feedback/not-found-view";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col">
      <NotFoundView />
    </main>
  );
}
