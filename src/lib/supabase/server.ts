// Client Supabase utilisé CÔTÉ SERVEUR (Server Components, Server Actions, Route Handlers).
// Il agit au nom de l'utilisateur connecté (lu depuis les cookies) : la RLS s'applique.
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Appelé depuis un Server Component : on ne peut pas écrire de cookie ici.
          // Sans gravité, le proxy (src/proxy.ts) rafraîchit la session à chaque requête.
        }
      },
    },
  });
}
