# Boutique LockedIn — feuille de route

Objectif : donner un **vrai usage aux pièces** gagnées en se concentrant, sans casser l'équilibre
du jeu. Règle d'or : **la boutique ne vend jamais de temps de focus, de place au classement
ni d'avantage dans un défi.** On achète du confort (protéger sa série) et du style (personnaliser
l'app et son profil).

Repères de prix : une bonne journée (2 h de focus) rapporte ~65 pièces, une semaine régulière
~400 pièces. Les nouveaux comptes reçoivent 100 pièces de bienvenue.

---

## Phase 1 — Les bases (✅ livrée le 6 déc. 2026)

| Article | Prix | Détail |
|---|---|---|
| 🧊 **Joker de série** | 150 | Si tu rates un jour, un joker est utilisé automatiquement à minuit passé et ta série continue (le jour raté ne compte pas, il est juste « gelé »). 2 jokers maximum en réserve. Un joker ne protège que les jours qui suivent son achat (pas de « réparation » après coup). |
| 🎨 **Couleurs d'accent** | 300 chacune | Remplacent l'orange brûlé dans toute l'app (boutons, anneau du chrono, graphiques) : Forêt, Océan, Prune, Encre. L'orange reste gratuit. Contrastes vérifiés (WCAG AA) en clair et en sombre. |

- Page **Boutique** (depuis les pièces de l'accueil et le profil), solde en haut, confirmation avant achat.
- Achat **atomique** côté base (fonction SQL `shop_buy`) : impossible de dépenser deux fois les mêmes pièces.
- Chaque achat est une ligne `coin_ledger` (motif `shop`) : le solde reste la somme du registre.

## Phase 2 — Personnaliser son profil (✅ livrée le 6 déc. 2026)

| Objet | Prix | Détail |
|---|---|---|
| 🏷️ **Titres de profil** | 200–500 | Concentré·e (200), Esprit zen, Bourreau de travail (300) ; réservés aux badges : Lève-tôt, Oiseau de nuit (300), Marathonien·ne (400), Champion·ne, Inarrêtable (500). Affichés sous le nom : profil, classement, fil, défis. |
| 🖼️ **Cadres d'avatar** | 250 | Papier, Or, Flamme (réservé au badge « Inarrêtable », 30 jours de série). Visibles partout où la photo apparaît. |
| ✨ **Effets de fin de session** | 300 | Confettis, Encre qui coule, Tampon « Locked in. » sur l'écran récapitulatif. Aperçu gratuit dans la boutique. Coupés si « Réduire les animations ». |
| 📸 **Thèmes de partage** | 200 | Papier, Braise, Minuit (l'ancien violet). « Encre » reste gratuit et par défaut. Aperçu gratuit. |

- Un objet acheté se met et s'enlève à volonté (« Utiliser » / « Retirer ») ; un seul par emplacement.
- Colonnes du profil : `title`, `avatar_frame`, `recap_effect`, `share_theme` (modifiables seulement par le serveur, après vérification de l'achat).

## Phase 3 — Social

| Idée | Prix indicatif | Détail |
|---|---|---|
| 🎁 Offrir un joker à un ami | 150 | Notification « Léa t'a offert un joker 🧊 ». |
| 💌 Réactions spéciales | 50 | Réactions animées dans le fil d'activité (lot de 5). |
| 🏁 Créer un défi « prestige » | 100 | Défi avec bannière et badge unique pour le gagnant (l'achat ne donne aucun avantage dans le défi). |

## Phase 4 — Événements et rareté

- **Articles saisonniers** (rentrée, examens, nouvel an), disponibles quelques semaines.
- **Récompenses de série** : la boutique offre un article à 30 / 100 jours de série.
- **Réduction du dimanche** pour ceux qui ont atteint leur objectif 5 jours dans la semaine.

## Garde-fous

- Les pièces viennent uniquement du focus chronométré, des badges et des défis : l'admin peut
  faire des corrections (ligne `adjustment`), jamais en masse sans raison.
- Pas d'achat avec de l'argent réel (les pièces restent une monnaie fictive).
- Les jokers n'agissent pas sur les classements ni les défis, seulement sur la série.
- Prix ajustables sans migration : le catalogue est dans `src/lib/domain/shop.ts`.

## Indicateurs à suivre (tableau de bord admin)

- Pièces gagnées vs dépensées par semaine (inflation de la monnaie).
- Articles les plus achetés, nombre de jokers utilisés.
- Effet des jokers sur la longueur des séries.
