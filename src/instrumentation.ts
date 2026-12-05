// Exécuté UNE fois au démarrage du serveur Next.js (dev, production, Vercel).
//
// Réglage réseau : depuis Node 22 récent (OpenSSL 3.5), les connexions HTTPS proposent
// par défaut un échange de clés « post-quantique » dont le premier message est plus gros.
// Sur certains réseaux (box, Wi-Fi), ce gros message est ralenti : chaque NOUVELLE
// connexion vers Supabase prenait ~0,9 s au lieu de ~0,1 s. On revient aux courbes
// classiques (X25519, P-256, P-384), standard et sûres, utilisées par les navigateurs
// depuis des années. Mesuré : connexion 860 ms → 80 ms (voir `npm run perf`).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // `.default` : l'objet du module (modifiable), pas la vue « import » en lecture seule.
    const tls = (await import("node:tls")).default;
    tls.DEFAULT_ECDH_CURVE = "X25519:P-256:P-384";
  }
}
