// Lecture du classement (fonction SQL `leaderboard`, appelée avec le client « utilisateur » :
// la fonction sait qui appelle grâce au jeton de connexion).
import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  leaderboardRange,
  rankRows,
  type LeaderboardPeriod,
  type LeaderboardScope,
  type RankedRow,
} from "@/lib/domain/leaderboard";
import { localDateKey } from "@/lib/domain/time";

export async function getLeaderboard(
  scope: LeaderboardScope,
  period: LeaderboardPeriod,
  viewer: { timezone: string },
  now: Date,
): Promise<RankedRow[]> {
  const today = localDateKey(now, viewer.timezone);
  const { from, to } = leaderboardRange(period, today, viewer.timezone);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("leaderboard", {
    p_scope: scope,
    p_from: from.toISOString(),
    p_to: to.toISOString(),
  });
  if (error) console.error("getLeaderboard", error);
  return rankRows(data ?? []);
}
