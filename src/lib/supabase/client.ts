// Client Supabase utilisé DANS LE NAVIGATEUR (composants "use client").
// Il ne peut lire/écrire que ce que les règles RLS autorisent pour l'utilisateur connecté.
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

export function createClient() {
  return createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
}
