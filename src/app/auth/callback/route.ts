// Retour après un clic sur le lien de l'e-mail ou après « Se connecter avec Google ».
// Deux formats possibles :
//   • ?code=...                    (Google, ou lien e-mail par défaut) → échange du code contre une session
//   • ?token_hash=...&type=email   (modèle d'e-mail personnalisé)      → vérification du jeton
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const rawNext = searchParams.get("next") ?? "/";
  // Seulement des chemins internes, pour éviter les redirections vers un site tiers.
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const supabase = await createClient();
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  }

  if (!ok) {
    return NextResponse.redirect(new URL("/login?error=callback", origin));
  }
  return NextResponse.redirect(new URL(next, origin));
}
