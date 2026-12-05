// Clôture planifiée des défis arrivés à échéance.
// Appelée par Vercel Cron (voir vercel.json) avec l'en-tête « Authorization: Bearer <CRON_SECRET> ».
// En plus, les pages Défis clôturent elles-mêmes les défis échus quand quelqu'un les ouvre :
// le résultat ne dépend donc pas de l'heure exacte du cron.
import { settleDueChallenges } from "@/lib/challenges/server";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const settled = await settleDueChallenges();
  return Response.json({ settled });
}
