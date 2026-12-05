// Lectures pour la page Stats et l'export CSV (client « utilisateur » : la RLS s'applique).
import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CsvSession } from "@/lib/domain/stats";
import type { Pause, Segment } from "@/lib/domain/timer";

const PAGE_SIZE = 1000; // Supabase renvoie au plus 1000 lignes par requête

const COLUMNS =
  "started_at, ended_at, focus_seconds, break_seconds, is_manual, mode, coins_earned, note, segments, pauses, activity:activities(id, name, emoji, color)";

/**
 * Sessions TERMINÉES de l'utilisateur commencées dans [from, to[ (instants UTC),
 * de la plus ancienne à la plus récente. Lit par paquets de 1000 pour ne rien perdre.
 */
export async function getFinishedSessions(userId: string, from?: Date, to?: Date): Promise<CsvSession[]> {
  const supabase = await createClient();
  const all: CsvSession[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabase
      .from("sessions")
      .select(COLUMNS)
      .eq("user_id", userId)
      .eq("status", "finished");
    if (from) query = query.gte("started_at", from.toISOString());
    if (to) query = query.lt("started_at", to.toISOString());
    const { data, error } = await query
      .order("started_at", { ascending: true })
      .order("id", { ascending: true }) // ordre stable entre deux paquets
      .range(offset, offset + PAGE_SIZE - 1);
    if (error) throw error;
    for (const row of data ?? []) {
      all.push({
        ...row,
        // Les colonnes JSON sont typées « Json » par Supabase.
        segments: row.segments as unknown as Segment[],
        pauses: row.pauses as unknown as Pause[],
      });
    }
    if (!data || data.length < PAGE_SIZE) return all;
  }
}
