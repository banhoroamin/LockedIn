@AGENTS.md

# LockedIn — notes de passation pour Claude

Lu automatiquement au début de chaque conversation. Le README (en français) décrit le projet,
l'installation, les règles des pièces et la roadmap ; ce fichier garde ce qui n'est pas ailleurs.

## L'utilisateur
- Débutant, parle français : expliquer chaque étape simplement, commenter le code non évident (en français).
- Ne jamais lui demander de coller la clé secrète Supabase ou un mot de passe dans le chat. Seul `.env.local` (gitignoré) contient des secrets.
- Méthode de travail : 9 étapes (tableau « État d'avancement » du README). Après chaque étape :
  lancer, vérifier que ça compile, tests Vitest + Playwright, résumé + comment tester à la main, puis commit (il l'a validé) et proposer l'étape suivante.

## Décisions déjà prises (ne pas re-débattre)
- Supabase cloud directement (projet `grzrpkdzdyubpbakcvvp`), pas de Docker.
- Sessions manuelles : comptent dans les stats perso et la série seulement, 0 pièce, exclues des classements/défis.
  Exception : l'admin peut cocher/décocher n'importe quelle session d'un participant sur la page d'un défi EN COURS
  (`adminSetChallengeSession` dans `src/lib/actions/admin.ts`, panneau `AdminChallengeSessions`).
- Chrono avec durée choisie (22 déc. 2026) : la session SE TERMINE pile à cette durée (`reconcile` → `finishAt`, `endedAtTarget`), sonne (`playAlarm(5)`) et ouvre le récap ; durée 0 = « Libre », sans fin. App fermée : `finishDueSessions` dans `/api/cron/tick`. Toute fin de session passe par `src/lib/sessions/complete.ts` (série, badges, défis, amis dépassés), sans utilisateur connecté. Retour après la fin : récap direct, sans la question « tu étais où ? ».
- Chrono, retour dans l'app après ≥ 2 s d'absence : question « écran verrouillé » (rien n'est compté) ou « j'ai quitté l'app » (sortie + pause stricte). Le web ne sait pas distinguer les deux.
- Écran verrouillé : pas de compte à rebours possible (Live Activity = app native). En quittant l'app, notification locale « Fin du bloc à HH:MM » (`ongoingNotice`, `showOngoing`), même étiquette `lockedin-timer` que l'alerte de fin, retirée au retour.
- Données de démo : même projet, `is_demo = true`, visibles seulement par l'admin. `npm run seed` (re)crée 5 faux amis (`demo_lea`… ; Zoé = demande en attente), 60 jours de sessions, 3 défis ; `npm run seed:clean` supprime tout (cascade depuis les comptes). Script : `scripts/seed-demo.mts` (Node lance le TypeScript directement).
- Design « Papier » (Figma `aQXMkuaJNGdbAAKraXtRQG`, pages Fondations / Composants / Écrans) : fond papier, encre, un seul accent orange brûlé ; Fraunces (titres, chiffres) + Instrument Sans (texte). Mode sombre « Encre ».
  - Couleurs : uniquement les variables de `globals.css` (`primary`, `soft`, `success`, `coin`…), jamais `amber-500` & co. ; mêmes valeurs que les variables Figma.
  - Utilitaires : `title-serif` (h1), `label-caps` (intitulés de section), `figure-serif` ; bouton `default` = encre, `accent` = orange, `outline` = bouton clair en relief.
  - Accueil « cadran + soleil » (choisi le 15 déc. 2026, maquettes `docs/maquettes/accueil.html`) : `SunHeader` (soleil = objectif du jour), `DurationDial` (0 à 3 h, 0 = libre), `DialBody` partagé avec le chrono ; géométrie pure dans `src/lib/domain/dial.ts`. Style validé puis étendu à tous les écrans le 17 déc. 2026.
  - Relief : `surface` = toute carte ou ligne de liste (fond clair, arrondi, ombre courte ; entourer avec `border-primary`), `raised` = objet plus haut (jeton, barre du bas, fenêtre), `sunk` + `bg-sunk` = champ, rainure, barre de progression, `domed` = gros bouton d'action. Plus de `rounded-sm border bg-card`.
  - Onglets : `SegmentedNav` / `segmentClass` (`src/components/layout/segmented.tsx`), plus d'onglets soulignés. Défis : `TypeIcon` / `TypeToken`. Rangs : `RankMark` (médaille or / argent / bronze). Pas de `py-*` sur `CardContent` (la carte a déjà sa marge).
  - Arrondis : `--radius` = 0.75rem ; cartes 1.25 à 1.5rem, champs 0.85rem, fenêtres 1.75rem.
  - Icônes d'activité : `ActivityIcon` / `ActivityToken` traduisent l'emoji stocké en base en icône dessinée ; un emoji sans équivalent s'affiche tel quel. `ActivityMark` = petite icône au fil du texte. Dans un `<option>`, garder l'emoji (texte seul).
  - Écrans vides : toujours `EmptyState` (`src/components/feedback/empty-state.tsx`) ; apparition des pages dans `src/app/(app)/template.tsx` (animations coupées si « Réduire les animations »).
  - Récap : on affiche total, part « temps de focus », part « bonus de série » (`splitSessionCoins`), jamais la décote ni de pourcentage.
- Boutique (phase 1, feuille de route `docs/boutique.md`) : catalogue et couleurs dans `src/lib/domain/shop.ts`, achat UNIQUEMENT via la fonction SQL `shop_buy` (verrou sur le profil, ligne `coin_ledger` reason `shop`, note = id de l'objet), objets dans `user_items`. Jokers de série : `used_on` = jour protégé ; consommés dans `getStreak` (`jokersToUse`), donc à la lecture, jamais par un job. Couleur : `profiles.accent`, appliquée par `AccentStyle` dans `(app)/layout.tsx`. Phase 2 : `profiles.title` / `avatar_frame` / `recap_effect` / `share_theme` (id d'objet, `equipItem`) ; `UserCard` et la fonction SQL `leaderboard` renvoient titre et cadre → `UserAvatar frame=…` et `ProfileTitle`.
- Stats : calcul dans `buildStatsReport` (`src/lib/stats/report.ts`), affichage `StatsReportView` partagé entre `/stats` et `/u/[pseudo]/stats` (onglets « Ses stats » / « Comparer », `?view=compare`, logique pure `src/lib/domain/compare.ts`). Stats d'un autre visibles seulement si la RLS laisse lire son profil (ami, public, admin) ; pas d'export ni de partage. Personnalisation des objets achetés aussi depuis le profil (`CustomizePanel`, mêmes actions `equipAccent` / `equipItem`).
- Admin : tableau de bord en haut de `/admin` (`admin_daily_stats`, `admin_overview`, démo exclue) ; `adminAddSession` ajoute une session « manuelle » pour un membre (depuis `/admin` ou la page d'un défi, où elle peut compter tout de suite). Vérifications communes des sessions manuelles : `src/lib/sessions/manual.ts` (server-only).
- Pièces de bienvenue : 100, données par `completeOnboarding` (ligne `coin_ledger` reason `adjustment`, note `bienvenue`, une seule fois). Les comptes de test/démo, activés directement en base, n'en ont pas.
- Pièces : voir « Règles du jeu » du README (24 pièces / 45 min, décote des pauses manuelles/strictes, pause < 15 s ignorée, bonus de série).
- Pas de sons d'ambiance (roadmap v2).
- Sessions : segments et pauses en JSONB sur la ligne `sessions` + colonne `version` (verrou optimiste) ; logique pure dans `src/lib/domain/timer.ts`.
- Écritures sensibles via server actions + client admin ; lectures côté client sous RLS (`can_view_user` inclut les amis acceptés depuis l'étape 4).
- Connexion iPhone : code OTP (8 chiffres sur ce projet) plutôt que lien magique. Aucun lien `{{ .ConfirmationURL }}` dans les e-mails : les filtres Microsoft 365 l'ouvrent et consomment le code (constaté le 19 déc. 2026, adresse d'école → `otp_expired`). Les modèles en ligne se modifient à la main dans Supabase.
- Bouton Google masqué tant que `NEXT_PUBLIC_GOOGLE_LOGIN` ≠ `true` (fournisseur non activé dans Supabase).

## Pièges techniques connus
- Performance (mesurée avec `npm run perf`) :
  - jamais `select(..., { count: "exact", head: true })` : les requêtes HEAD de comptage prennent ~0,9 s ; lire les id et compter ;
  - `getCurrentUser()` utilise `getClaims()` (vérif locale ES256), pas `getUser()` (aller-retour réseau) ;
  - `src/instrumentation.ts` force les courbes TLS classiques (le post-quantique d'OpenSSL 3.5 coûtait ~0,8 s par connexion sur ce réseau) ;
  - chrono : Pause / Reprendre / Passer sont « optimistes » (`use-session-timer.ts`), le serveur confirme ensuite ;
  - `src/app/(app)/loading.tsx` : squelette affiché tout de suite au changement d'onglet (en test, viser les éléments par rôle : une copie cachée de la page existe un instant).
- `sessions` ↔ `profiles` ont deux liens (direct et via `reactions`) : embarquer avec `profiles!sessions_user_id_fkey(...)`.
- Pièces : `coin_ledger` est la seule source du solde ; ses lignes « session » suivent `sessions.coins_earned` via le trigger `sync_session_coins` (ne pas les écrire à la main). Badges : familles à paliers (`BADGE_FAMILIES`, bronze/argent/or = +10/25/50 ; un palier = un `badge_id`, ne jamais renommer un id existant : boutique et base en dépendent) dans `src/lib/domain/progression.ts`, médaille dessinée `BadgeMedal` (couleurs `--bronze/--silver/--gold` de `globals.css`), attribution dans `src/lib/progression/server.ts` (`awardBadges`, appelé par `afterSessionFinished` et `addManualSession`). Une session coupée par la limite de 12 h n'a pas de bonus de série (une session arrivée à la durée choisie, si).
- Défis : la décision (gagnants, pot) est dans `src/lib/domain/challenges.ts` ; mises / clôture / remboursement passent UNIQUEMENT par les fonctions SQL `challenge_join`, `challenge_leave`, `challenge_settle` (atomiques, service role). Clôture : `settleDueChallenges()` via `after()` sur les pages Défis + cron Vercel (`CRON_SECRET`, `/api/cron` est public dans `src/proxy.ts`). Les chiffres d'un défi sont lus avec le client admin APRÈS vérification de visibilité sous RLS (participants pas forcément amis entre eux).
- Notifications : toujours passer par `notify()` / `enqueue()` (`src/lib/notifications/server.ts`) avec une `dedupKey` ; jamais de `webpush` direct. Les alertes du chrono sont reprogrammées à chaque action (`scheduleTimerAlerts` dans `run()`/`startSession`) ; une alerte déjà échue mais pas encore envoyée n'est JAMAIS effacée (l'app se synchronise pile à la fin du bloc) : elle part tout de suite. Le job tourne chaque minute → alerte jusqu'à ~60 s en retard si l'app est fermée. Le service worker affiche TOUJOURS une notification (iOS retire l'abonnement sinon) ; étiquette `lockedin-timer` partagée avec `src/lib/alarm.ts`.
- `/api/cron/*` est public dans `src/proxy.ts` (protégé par `CRON_SECRET`). Les pages streamées (`loading.tsx`) renvoient 200 même sur `notFound()` : en test, vérifier le contenu « 404 ».
- Ne jamais exporter depuis un fichier `"use server"` une fonction sans vérification d'utilisateur : elle devient appelable par le navigateur.
- Insertion groupée PostgREST : les colonnes absentes d'une ligne deviennent `null` (pas la valeur par défaut) → insérer séparément les lignes de formes différentes.
- Realtime : `sessions`, `friendships`, `reactions` sont dans la publication `supabase_realtime` ; `RealtimeRefresh` fait `router.refresh()`.
- Dépôt GitHub privé : `banhoroamin/LockedIn` (push après chaque étape).
- **Node 22 obligatoire** (nvm ; `.nvmrc`). Dans un shell : `export NVM_DIR="$HOME/.nvm"; . "$NVM_DIR/nvm.sh"; nvm use 22`.
- Supabase CLI (dev dependency) : `npx supabase db push --remote --yes`, `npm run db:types`, `npx supabase db query --remote --read-only "..."`.
- **Ne jamais faire `supabase config push`** avec `supabase/config.jsonc` (écraserait 14 réglages du projet).
- Les nouvelles tables n'ont pas de droits par défaut : ajouter des `grant` explicites dans chaque migration.
- Next 16 : `src/proxy.ts` remplace middleware ; `npm run typecheck` = `next typegen && tsc`.
- Lint React 19 : pas de `Date.now()` dans un composant serveur → `currentDate()` de `src/lib/domain/time.ts`.
- Pas de `window.confirm()` → `src/components/ui/confirm-dialog.tsx`.
- Appel d'une server action depuis un bouton : toujours via `safeAction(() => action(...))` (`src/lib/safe-action.ts`) puis `if (!res) return;` — sinon une coupure réseau fait planter la page. Les formulaires passent par `useFormAction` (déjà protégé).
- Next 16 : `error.tsx` reçoit `retry` (pas `reset`). Pages d'erreur : `src/app/(app)/error.tsx`, `(app)/not-found.tsx`, `not-found.tsx`, `global-error.tsx` ; bandeau hors connexion `OfflineBanner`.
- Accessibilité : `tests/e2e/a11y.spec.ts` (axe, WCAG AA, thèmes sombre et clair) doit rester vert ; toute barre `role="progressbar"` a un `aria-label` ; pas d'`opacity` sur du texte (contraste).
- Tests e2e : `tests/e2e/helpers/test-user.ts` crée/supprime un compte jetable (nécessite `.env.local`).
  Lancer la suite plusieurs fois d'affilée peut dépasser la limite Supabase de vérifications de connexion
  (« lien invalide ou expiré » sur /login) : attendre ~5 min avant de relancer.
  La copie cachée de `loading.tsx` provoque des « strict mode violation » : toujours `.filter({ visible: true })` sur les `getByText` / `getByTestId`.
- Test sur iPhone en Wi-Fi : `allowedDevOrigins` dans `next.config.ts` (http, donc pas d'installation PWA ni de notifications).

## Production (déployée le 6 déc. 2026)
- URL : **https://lockedin-focus.vercel.app** — projet Vercel `amin-s/lockedin`, relié au dépôt GitHub : chaque push sur `main` redéploie.
- Fonctions Vercel à Londres (`lhr1` dans `vercel.json`), comme Supabase (`eu-west-2`).
- Variables : envoyées depuis `.env.local` avec `printf '%s' "$v" | npx vercel env add NOM production` (jamais affichées). Une variable `NEXT_PUBLIC_*` modifiée → redéployer (`npx vercel redeploy <url> --target production`).
- Job chaque minute : pg_cron `lockedin-tick` → `/api/cron/tick` (secret dans le coffre-fort Supabase `cron_secret`). Vérifier : `cron.job_run_details`, `net._http_response`.
- Écrire sur la base en ligne avec `supabase db query --remote` demande `--yes` : toujours demander l'accord de l'utilisateur avant.
- Seul compte réel : `lychaos` (admin).
