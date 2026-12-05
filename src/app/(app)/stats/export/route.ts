// Export CSV de toutes les sessions terminées de l'utilisateur connecté.
// Lien « Exporter (CSV) » de la page Stats → le navigateur télécharge le fichier.
import { getCurrentProfile } from "@/lib/auth";
import { localDateKey } from "@/lib/domain/time";
import { sessionsToCsv } from "@/lib/domain/stats";
import { getFinishedSessions } from "@/lib/sessions/stats-queries";

export async function GET() {
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_activated) {
    return new Response("Non connecté", { status: 401 });
  }

  const sessions = await getFinishedSessions(profile.id);
  const csv = sessionsToCsv(sessions, profile.timezone);
  const today = localDateKey(new Date(), profile.timezone);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lockedin-sessions-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
