# 🔒 LockedIn

Application de suivi du temps de concentration, sociale et gamifiée, pour un petit groupe d'amis.
Progressive Web App (installable sur iPhone et Android), **sans paywall, sans pub, sans paiement**.

**Stack** : Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn/ui · Supabase (Postgres, Auth, Realtime, Storage, pg_cron) · Recharts · Vitest · Playwright.
**Hébergement** : Vercel (gratuit) + Supabase (gratuit). En ligne : https://lockedin-focus.vercel.app

---

## Sommaire

1. [État d'avancement](#état-davancement)
2. [Lancer le projet en local](#lancer-le-projet-en-local)
3. [Étape A : créer et brancher Supabase](#étape-a--créer-et-brancher-supabase)
4. [Étape B : connexion Google (facultatif)](#étape-b--connexion-google-facultatif)
5. [Étape C : déployer sur Vercel](#étape-c--déployer-sur-vercel)
6. [Installer l'app sur un téléphone](#installer-lapp-sur-un-téléphone)
7. [Tests](#tests)
8. [Organisation du code](#organisation-du-code)
9. [Règles du jeu (pièces)](#règles-du-jeu-pièces)
10. [Roadmap v2 — version native avec Expo / React Native](#roadmap-v2--version-native-avec-expo--react-native)

---

## État d'avancement

| Étape | Contenu | État |
|---|---|---|
| 1 | Setup, Supabase, auth (code e-mail + Google), code d'invitation, profil, activités, PWA | ✅ |
| 2 | Chronomètre + Pomodoro, sessions persistantes, historique, ajout/édition manuelle | ✅ |
| 3 | Statistiques, heatmap, score de productivité, export CSV | ✅ |
| 4 | Amis, statut en direct, fil d'activité, réactions | ✅ |
| 5 | Classements | ✅ |
| 6 | Pièces, séries, badges, niveaux | ✅ |
| 7 | Défis (4 types, mises, clôture automatique, chat) | ✅ |
| 8 | Notifications push, image de partage, admin | ✅ |
| 9 | Finitions, accessibilité, tests | ✅ |

---

## Lancer le projet en local

Prérequis : **Node.js 22 ou plus récent** (obligatoire : avec Node 20, le client Supabase plante côté serveur).
Avec nvm : `nvm install 22 && nvm alias default 22` (le fichier `.nvmrc` du projet indique la version).

```bash
npm install
cp .env.example .env.local   # puis remplir les valeurs (voir Étape A)
npm run dev                  # http://localhost:3000
```

Tant que `.env.local` n'est pas rempli, l'app affiche une page « Configuration requise ».

---

## Étape A : créer et brancher Supabase

### A1. Créer le projet

1. Va sur [supabase.com](https://supabase.com) → **New project**.
2. Nom : `lockedin`. Région : **West EU (Ireland)** ou **Central EU (Frankfurt)**. Choisis un mot de passe de base de données **et note-le** (il sert pour `supabase link`).
3. Attends ~2 minutes que le projet soit prêt.

### A2. Récupérer les clés → `.env.local`

Dans le projet Supabase : **Project Settings → API Keys** (ou bouton **Connect**).

| Variable dans `.env.local` | Où la trouver |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL (`https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | clé **publishable** (`sb_publishable_…`) ou ancienne clé `anon` |
| `SUPABASE_SECRET_KEY` | clé **secret** (`sb_secret_…`) ou ancienne `service_role` — ⚠️ ne jamais la partager ni la commiter |
| `INVITE_CODE` | le code que tu donneras à tes amis (ex. `focus-2026`) |
| `ADMIN_EMAILS` | ton adresse e-mail (tu deviendras admin automatiquement) |

### A3. Créer les tables (migrations)

Les fichiers SQL de `supabase/migrations/` décrivent toute la base. On les envoie avec la CLI Supabase (déjà installée dans le projet) :

```bash
npx supabase login                               # ouvre le navigateur pour te connecter
npx supabase link --project-ref <ref-du-projet>  # le « ref » est dans l'URL : https://<ref>.supabase.co
npx supabase db push                             # applique les migrations
```

À chaque nouvelle étape, il suffira de relancer `npx supabase db push`.

### A4. Configurer l'authentification

Dans Supabase → **Authentication** :

1. **URL Configuration**
   - *Site URL* : `http://localhost:3000` (à remplacer par l'URL Vercel après le déploiement).
   - *Redirect URLs* : ajouter `http://localhost:3000/**` et, plus tard, `https://<ton-app>.vercel.app/**`.
2. **Emails → Templates** (⚠️ sur le plan gratuit, modifiable seulement **après** avoir branché un SMTP, voir point 3). Les modèles prêts à l'emploi sont dans `supabase/templates/` : colle-les dans **Magic Link** *et* **Confirm signup**. L'essentiel est d'y faire apparaître le code :
   ```html
   <h2>Ton code LockedIn</h2>
   <p style="font-size:28px;letter-spacing:6px"><strong>{{ .Token }}</strong></p>
   ```
   > Pourquoi un code ? Sur iPhone, un lien d'e-mail s'ouvre dans Safari et pas dans l'app installée : la connexion se ferait au mauvais endroit. Le code se tape directement dans l'app.
   >
   > ⚠️ **Ne mets aucun lien `{{ .ConfirmationURL }}` dans ces modèles** : les messageries d'école ou d'entreprise (Microsoft 365…) ouvrent les liens pour les vérifier, ce qui annule le code avant que la personne le tape.
3. **⚠️ Limite d'e-mails** : le serveur d'e-mails intégré à Supabase n'envoie que **quelques e-mails par heure**. Pour un groupe d'amis, branche un SMTP gratuit :
   - crée un compte [Resend](https://resend.com) (3 000 e-mails/mois gratuits), récupère une clé API ;
   - Supabase → **Authentication → Emails → SMTP Settings** : hôte `smtp.resend.com`, port `465`, utilisateur `resend`, mot de passe = la clé API, expéditeur = une adresse de ton domaine (ou `onboarding@resend.dev` pour tester).

### A5. Vérifier

```bash
npm run dev
```

Ouvre http://localhost:3000 → page de connexion → saisis ton e-mail → tape le code reçu → écran de bienvenue (code d'invitation, pseudo, fuseau, objectif) → accueil.

---

## Étape B : connexion Google (facultatif)

1. [Google Cloud Console](https://console.cloud.google.com) → crée un projet → **APIs & Services → OAuth consent screen** (type *External*, nom « LockedIn »).
2. **Credentials → Create credentials → OAuth client ID** → *Web application*.
   - *Authorized redirect URI* : `https://<ref>.supabase.co/auth/v1/callback`
3. Copie le *Client ID* et le *Client secret* dans Supabase → **Authentication → Sign In / Providers → Google** → active.
4. Affiche le bouton : `NEXT_PUBLIC_GOOGLE_LOGIN=true` dans `.env.local` (et dans Vercel, puis redéploie).

Les comptes créés via Google passent aussi par l'écran du code d'invitation.

---

## Étape C : déployer sur Vercel

1. Pousse le projet sur un dépôt GitHub (privé, c'est très bien).
2. [vercel.com](https://vercel.com) → **Add New → Project** → importe le dépôt (Vercel détecte Next.js tout seul).
3. **Environment Variables** : recopie toutes les variables de `.env.local`, en mettant `NEXT_PUBLIC_SITE_URL=https://<ton-app>.vercel.app`.
4. **Deploy**.
5. Retourne dans Supabase → Authentication → URL Configuration : remplace la *Site URL* par l'URL Vercel et ajoute-la aux *Redirect URLs*.
6. Notifications : l'app s'identifie auprès d'Apple / Google avec `NEXT_PUBLIC_SITE_URL` (une adresse `mailto:` était refusée par Apple, erreur 403 BadJwtToken).
7. **Job planifié chaque minute** (fin de Pomodoro, rappels, clôture des défis). L'offre gratuite de Vercel ne lance `vercel.json` qu'une fois par jour : on demande donc à Supabase d'appeler l'app chaque minute. Dans Supabase → *SQL Editor*, en remplaçant les deux valeurs :

   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select vault.create_secret('<valeur de CRON_SECRET>', 'cron_secret');
   select cron.schedule('lockedin-tick', '* * * * *', $$
     select net.http_get(
       url := 'https://<ton-app>.vercel.app/api/cron/tick',
       headers := jsonb_build_object('Authorization', 'Bearer ' ||
         (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret'))
     );
   $$);
   ```

> 💡 Un projet Supabase gratuit se met en pause après 7 jours sans aucune activité. Avec un usage quotidien entre amis, ça n'arrive pas ; sinon, un clic sur « Restore » dans le tableau de bord le relance.

---

## Installer l'app sur un téléphone

- **iPhone (Safari)** : ouvrir l'URL → bouton **Partager** → **Sur l'écran d'accueil**. Les notifications push nécessitent iOS 16.4+ et l'app installée de cette façon.
- **Android (Chrome)** : un bandeau « Installer » apparaît dans l'app, ou menu ⋮ → **Installer l'application**.

---

## Tests

```bash
npm test            # Vitest : logique métier (pièces, pseudo, …)
npm run test:e2e    # Playwright : parcours dans un navigateur (démarre l'app tout seul)
npm run typecheck   # vérification TypeScript
npm run lint        # ESLint
npm run build       # build de production
npm run perf        # mesure la latence (version de production locale, port 3100)
```

Première fois pour Playwright : `npx playwright install chromium`.

Les tests de bout en bout comprennent un **audit d'accessibilité automatique** (`tests/e2e/a11y.spec.ts`, outil axe : contrastes, libellés, rôles… selon les règles WCAG 2.1 AA, en thème sombre et clair) et des tests **sans réseau** (`tests/e2e/errors.spec.ts`).

---

## Organisation du code

```
supabase/migrations/     schéma SQL + sécurité RLS (un fichier par étape)
src/proxy.ts             s'exécute avant chaque page : session + redirection vers /login
src/app/                 pages (App Router)
  login/ onboarding/     connexion et fin d'inscription
  (app)/                 pages réservées aux membres (barre de navigation en bas)
  auth/                  retour des liens e-mail / Google, déconnexion
  manifest.ts, icon.tsx  PWA (manifest et icônes générées)
src/lib/
  supabase/              clients Supabase (navigateur, serveur, admin)
  actions/               Server Actions : écritures côté serveur
  domain/                logique métier pure, testée (points.ts, profile.ts…)
  i18n/                  traductions (fr.ts) et fonction t()
src/components/          composants d'interface (ui/ = shadcn)
public/sw.js             service worker (installation + notifications push)
tests/unit, tests/e2e    tests Vitest et Playwright
```

**Principe de sécurité** : le navigateur *lit* la base (filtrée par la RLS) ; tout ce qui touche aux points, stats et défis est *écrit* côté serveur. Les colonnes sensibles du profil (rôle, activation) ne sont pas modifiables depuis le navigateur.

**Ajouter une langue** : copier `src/lib/i18n/fr.ts` en `en.ts`, traduire, puis l'enregistrer dans `src/lib/i18n/index.ts`.

---

## Règles du jeu (pièces)

Les pièces sont une monnaie fictive, **sans aucun lien avec de l'argent réel**.

- 100 pièces offertes à l'inscription (une seule fois, à la fin de la création du profil).
- 24 pièces pour 45 min de focus sans interruption (proportionnel à la durée).
- Les pauses prévues d'un Pomodoro sont gratuites ; seules les pauses manuelles comptent.
- Pause < 15 s ignorée. 1re pause gratuite, puis −5 % par pause, plancher à 75 % (18 pièces / 45 min).
- Bonus de série : +5 % par semaine complète, max +20 %.
- Sessions ajoutées à la main : comptent dans tes stats et ta série, mais 0 pièce et hors classements/défis.

### Série, niveaux et badges (accueil et Profil)

- **Série** 🔥 : nombre de jours d'affilée où tu as atteint ton objectif quotidien (sessions manuelles comprises). Tant que l'objectif du jour n'est pas atteint, la série d'hier reste affichée : tu as jusqu'à minuit pour la prolonger. La série au moment de terminer une session donne le bonus de pièces (+5 % dès 7 jours).
- **Pièces** : le solde (en haut de l'accueil et sur le Profil) est la somme d'un registre : pièces des sessions + récompenses des badges. Modifier une session (elle devient « manuelle ») ou la supprimer retire ses pièces automatiquement.
- **Niveau** : basé sur le temps de focus **chronométré** total. Passer du niveau N au niveau N+1 demande N heures (niveau 2 = 1 h, niveau 3 = 3 h, niveau 10 = 45 h). Titres : Débutant·e, Apprenti·e (5), Concentré·e (10), Machine (15), Moine zen (20), Légende (30).
- **Badges** : 9 familles, la plupart en 3 paliers **bronze → argent → or** (+10 / +25 / +50 pièces, une seule fois chacun) : Dans la zone (1 / 2 / 3 h sans pause manuelle), Marathon (session de 3 / 5 / 8 h), Lève-tôt et Oiseau de nuit (1 / 10 / 30 sessions avant 7 h ou après 23 h), Pomodoro (10 / 50 / 200), Série (3 / 7 / 30 jours), Défis gagnés (1 / 3 / 10), Heures de focus (10 / 100 / 500 h), plus *Premier pas* (unique, +10). Sur le Profil, chaque famille montre sa médaille et une barre vers le palier suivant ; la toucher ouvre la liste des paliers. Les nouveaux badges s'affichent dans le récapitulatif de fin de session ; tes amis voient ton niveau, ta série et tes badges (pas ton solde).
- **Boutique** (pièces de l'accueil ou bouton « Boutique » du profil) : 🧊 **joker de série** (150 pièces, 2 en réserve au maximum) utilisé automatiquement si tu rates un jour — la série continue, le jour raté ne compte pas, et un joker ne protège que les jours qui suivent son achat ; 🎨 **couleurs d'accent** (300 pièces, permanentes) qui remplacent l'orange dans toute l'app ; 🏷️ **titres de profil**, 🖼️ **cadres d'avatar**, ✨ **effets de fin de session** et 📸 **thèmes de l'image partagée** (certains titres et le cadre Flamme demandent le badge assorti). Feuille de route des prochains objets : [`docs/boutique.md`](docs/boutique.md).

### Score de productivité (page Stats)

Note sur 100, calculée sur la période affichée (seulement les jours déjà passés, et pas avant ton inscription) :

- **50 %** objectif quotidien : moyenne, jour par jour, de « temps de focus ÷ objectif » (plafonné à 100 % par jour : un gros jour ne rattrape pas un jour vide) ;
- **30 %** régularité : part des jours avec au moins une session ;
- **20 %** sans interruption : sessions chronométrées sans pauses manuelles (même barème que la décote des pièces). Si tu n'as que des sessions ajoutées à la main, ce critère est ignoré.

La heatmap colore chaque jour selon ton objectif : moins de 50 %, au moins 50 %, objectif atteint, 150 % et plus.

### Amis (page Amis)

- **Ajouter un ami** : Amis → *Gérer* → cherche son `@pseudo` (ou son nom) → *Ajouter*. Il voit une pastille sur l'onglet Amis et accepte. Si vous vous envoyez une demande en même temps, vous devenez amis directement.
- **En ce moment** : les amis en session, avec leur chrono qui avance, mis à jour en temps réel (Supabase Realtime).
- **Fil d'activité** : tes sessions terminées et celles de tes amis. Les sessions ajoutées à la main sont signalées comme telles.
- **Réactions** : 🔥 💪 👏 🎉 🧠 sur les sessions de tes amis (une fois chaque emoji, re-cliquer l'enlève).
- **Confidentialité** : un profil « Mes amis seulement » n'est visible (sessions, stats, bio) que par ses amis ; les autres membres ne voient que le pseudo, le nom et la photo, pour pouvoir t'ajouter.

### Classements

- **Où** : Amis → *Classement* (ou la carte « Classement de la semaine » sur l'accueil).
- **Qui** : *Amis* = toi + tes amis ; *Global* = tous les profils publics. Un profil « Mes amis seulement » n'apparaît jamais dans le classement global.
- **Quand** : aujourd'hui, cette semaine (lundi → dimanche), ce mois ou depuis toujours, dans ton fuseau horaire. Une session compte pour le jour où elle a commencé.
- **Quoi** : le temps de focus des sessions **chronométrées** uniquement (les ajouts manuels sont exclus). Égalités : même rang (1, 2, 2, 4).
- Le classement se met à jour en direct quand quelqu'un termine une session.

### Défis (onglet Défis)

- **Créer** : Défis → *Créer un défi* → type, cible, dates (fin incluse), activités qui comptent (catégories), mise facultative, public ou non, amis à inviter. Le créateur rejoint son défi et paie sa mise tout de suite.
- **4 types** :
  - 🎯 *Objectif solo* : chacun doit atteindre la cible ; ceux qui y arrivent se partagent le pot.
  - 🏁 *Course* : le premier à atteindre la cible gagne tout le pot, et le défi se termine aussitôt. Si personne n'y arrive à temps, chacun récupère sa mise.
  - 🤝 *Objectif d'équipe* : les heures de tous s'additionnent. Cible atteinte → chacun récupère sa mise (pot partagé) ; sinon les mises sont perdues.
  - 🔥 *Série* : faire au moins X minutes chaque jour. Un jour raté (après minuit, dans le fuseau du créateur) = éliminé. Ceux qui tiennent jusqu'au bout se partagent le pot.
- **Ce qui compte** : seules les sessions **chronométrées** commencées pendant le défi, d'une activité de la bonne catégorie. À la fin d'une session, elle est comptée pour tous tes défis compatibles ; tu peux décocher un défi dans le récapitulatif. En rejoignant un défi déjà commencé, tes sessions depuis le début du défi sont comptées.
- **Mises** : on ne peut pas miser plus que son solde. Quitter un défi en cours rend la mise (le créateur, lui, peut seulement l'annuler : tout le monde est remboursé). Un pot que personne ne gagne est perdu.
- **Inviter** : depuis la page du défi (*Inviter* pour tes amis, ou *Copier le lien* pour n'importe quel membre). Un défi public est visible par les amis du créateur, qui peuvent le rejoindre.
- **Page du défi** : classement interne avec barres de progression, mis à jour en direct, discussion entre participants, sessions comptées.
- **Clôture automatique** : à la date de fin, le défi est clôturé, les gagnants désignés et les pièces distribuées. La clôture se fait dès que quelqu'un ouvre l'app après l'échéance, et chaque nuit par un job planifié (`/api/cron/tick`, voir « Notifications »). Chaque participant reçoit une notification avec le résultat.
- Badge 🥇 *Champion·ne* pour un premier défi gagné.

### Notifications (Paramètres → Notifications)

- **Activer** : bouton « Activer les notifications sur cet appareil » (à faire sur chaque téléphone / ordinateur). Sur iPhone, il faut d'abord **installer l'app** sur l'écran d'accueil (iOS 16.4 ou plus) et l'ouvrir depuis son icône ; les notifications ne marchent qu'en HTTPS, donc après le déploiement (pas en Wi-Fi local).
- **Types** (chacun désactivable) : fin de bloc Pomodoro / durée choisie atteinte (le chrono s'arrête et la session est enregistrée) et « Tu es toujours là ? » (4 h sans interaction) · rappel quotidien à l'heure choisie si l'objectif n'est pas atteint · série en danger (à 22 h) · demandes d'ami et encouragements (bouton « Allez ! 💪 » à côté d'un ami en session) · un ami t'a dépassé au classement de la semaine · défis (invitation, moins de 24 h restantes, résultat).
- **Fonctionnement** : chaque notification est d'abord écrite dans une file d'envoi (`notification_outbox`), puis envoyée par Web Push. Les notifications immédiates partent tout de suite ; les programmées (fins de Pomodoro, rappels…) sont envoyées par le job `/api/cron/tick`, appelé chaque minute une fois l'app déployée (voir Étape C, point 7). En local, seules les immédiates et le bouton « Tester » fonctionnent.
- **Clés** : `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (générées avec `npx web-push generate-vapid-keys`, la clé privée est secrète) et `CRON_SECRET` (protège `/api/cron/tick`).

### Partager sa progression

Stats → **Partager** : image au format story (9:16) ou carré, avec le temps du jour et de la semaine, la série, l'activité principale et un mini-graphique de la semaine. Sur téléphone, le menu de partage s'ouvre (Instagram, WhatsApp…) ; sinon l'image est téléchargée.

### Administration (rôle admin)

Profil → icône bouclier → **/admin** : liste des membres (e-mail, temps total, dernière session, appareils notifiés), suppression d'un compte et de toutes ses données, modération des messages des défis (masquer / réafficher). Le rôle admin est donné automatiquement aux adresses listées dans `ADMIN_EMAILS` lors de l'inscription.

### Données de démo (pour tester avec une app « remplie »)

```bash
npm run seed        # (re)crée la démo : 5 faux amis, 60 jours de sessions, 3 défis
npm run seed:clean  # supprime toute la démo
```

Les comptes de démo (`@demo_lea`, `@demo_hugo`, `@demo_ines`, `@demo_karim`, `@demo_zoe`) sont marqués « démo » : **seul l'admin les voit**, ils n'apparaissent jamais dans le classement global. Quatre sont tes amis (Léa est en pleine session, avec une série de près de 60 jours), Zoé t'a envoyé une demande d'ami. Tu participes à deux défis et tu es invité au troisième (mise : 20 pièces). Relancer `npm run seed` remet tout à zéro, avec les dates recalées sur aujourd'hui.

---

## Roadmap v2 — version native avec Expo / React Native

Fonctionnalités impossibles (ou peu fiables) en PWA, volontairement non simulées :

- **Blocage des autres applications** pendant une session (Screen Time API sur iOS, UsageStats sur Android).
- **Live Activities / Dynamic Island** (chrono visible sur l'écran verrouillé de l'iPhone).
- **Widgets d'écran d'accueil** (temps du jour, série).
- **Alarme sonore en arrière-plan** sur iOS : en PWA, seule la notification push arrive quand l'app est fermée.
- **Fonds sonores** du mode concentration (bruit blanc, pluie, lo-fi) — reportés à plus tard.
