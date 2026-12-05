// Client Supabase « administrateur » : utilise la clé SECRÈTE et IGNORE la RLS.
// ⚠️ À n'utiliser que dans du code serveur, après avoir vérifié qui est l'utilisateur.
// C'est par lui que passent les écritures sensibles (activation du compte, points, stats…).
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { SUPABASE_URL } from "@/lib/env";

export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) {
    throw new Error("SUPABASE_SECRET_KEY manquante dans .env.local");
  }
  return createClient<Database>(SUPABASE_URL, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
