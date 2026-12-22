// Job planifié unique : fin des chronos arrivés à la durée choisie, clôture des défis échus, notifications programmées, envoi de la file.
// Appelé avec l'en-tête « Authorization: Bearer <CRON_SECRET> » :
//   • chaque nuit par Vercel Cron (vercel.json, offre gratuite = 1 fois par jour) ;
//   • chaque minute par Supabase (pg_cron + pg_net), à configurer après le déploiement
//     (voir README, section Notifications).
import { settleDueChallenges } from "@/lib/challenges/server";
import { runScheduledChecks } from "@/lib/notifications/scheduled";
import { dispatchDue } from "@/lib/notifications/server";
import { finishDueSessions } from "@/lib/sessions/server";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  // D'abord les chronos : leur temps doit compter avant la clôture d'un défi, et leur récap
  // doit exister avant l'envoi de la notification qui y mène.
  const finished = await finishDueSessions();
  const settled = await settleDueChallenges();
  const planned = await runScheduledChecks();
  const sent = await dispatchDue(200);
  return Response.json({ finished, settled, planned, sent });
}
