// Le « proxy » (anciennement « middleware » avant Next.js 16) s'exécute avant chaque page.
// Rôle ici : rafraîchir la session Supabase et rediriger les visiteurs non connectés.
// Les vérifications « fortes » (compte activé, admin…) sont faites dans les pages elles-mêmes.
import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  SUPABASE_PUBLISHABLE_KEY,
  SUPABASE_URL,
  isSupabaseConfigured,
} from "@/lib/env";

// Pages accessibles sans être connecté.
// /api/cron : protégé par son propre secret (CRON_SECRET), pas par la connexion.
const PUBLIC_PATHS = ["/login", "/auth", "/setup", "/offline", "/api/cron"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));

  // Supabase pas encore configuré → page d'aide.
  if (!isSupabaseConfigured) {
    if (isPublic) return NextResponse.next();
    return NextResponse.redirect(new URL("/setup", request.url));
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // On recopie les cookies rafraîchis sur la requête ET sur la réponse.
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers ?? {}).forEach(([key, value]) =>
          response.headers.set(key, value),
        );
      },
    },
  });

  // getClaims() vérifie le jeton (et le rafraîchit si besoin).
  const { data } = await supabase.auth.getClaims();
  const isLoggedIn = Boolean(data?.claims?.sub);

  if (!isLoggedIn && !isPublic) {
    const url = new URL("/login", request.url);
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Note : on ne redirige PAS « connecté + /login → / » ici. Le jeton peut sembler valide
  // alors que le compte a été supprimé : cette décision est prise par la page /login,
  // qui vérifie l'utilisateur auprès de Supabase (sinon : boucle de redirections).

  return response;
}

export const config = {
  // On ignore les fichiers statiques, les icônes, le manifest et le service worker.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|pwa-icon|manifest.webmanifest|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|mp3|txt)$).*)",
  ],
};
