# CLAUDE.md — Upyourleads RPG Training Simulator (Master Spec)

## 1. Vision & Objectifs du Produit
Serious Game RPG B2B de formation initiale (*Onboarding Junior*) et de remise à niveau (*Detox CRM Senior*) pour **Vendeurs (VN/VO/Pro)**, **E-sellers (BDC)** et **Encadrants (Chefs des Ventes / Directeurs de Plaque)** en concessions automobiles.
- **Axe 1 (Méthode Commerciale) :** Ancrer les réflexes face aux leads digitaux (loi de décroissance web, vendre le RDV sans lâcher de remise à froid, rebondir sur le stock disponible, persévérance omnicanale, discipline d'agenda).
- **Axe 2 (Maîtrise Upyourleads) :** Reproduire fidèlement la plateforme **Upyourleads**, paramétrée sur mesure par le **CSM** (`/studio`) pour simuler le jumeau numérique exact du groupe client.
- **Axe 3 (Adoption & Pilotage Direction) :** Connexion PIN 10s, bouton d'urgence showroom, humour terrain, coupe inter-concessions, et **Rapport Exécutif & Plan de Coaching (`/report/[slug]`)** pour la Direction client.
- **Images de référence UI :** Toujours inspecter les captures réelles d'Upyourleads dans `docs/screenshots/` avant de construire un écran.

## 2. Stack Technique & Règles d'Architecture Inviolables
- **Framework :** Next.js 15 (App Router), React 19, TypeScript strict (`strict: true`, `noImplicitAny: true`).
- **UI & Motion :** Tailwind CSS + `shadcn/ui` + `lucide-react` + `framer-motion`. **INTERDICTION absolue de `<canvas>`, Phaser, PixiJS ou Three.js** : toute la scène 2D et l'UI métier sont en React DOM pour une synchronisation parfaite et une testabilité totale.
- **Contrats & State :** `zod` (`src/schemas/`), moteur pur (`src/engine/`), `zustand` avec middleware `persist` (`src/store/`).
- **DB & ORM :** PostgreSQL (Supabase) + `drizzle-orm` (`src/db/`), avec **mode Fallback `localStorage` automatique** si `DATABASE_URL` n'est pas joignable.
- **Qualité :** `vitest` (couverture 100 % sur `src/engine/`) + `@playwright/test`. Package manager : `pnpm`.
- **Isolation Headless (`src/engine/`) :** Zéro import `react`, `next` ou DOM dans `src/engine/`. Toutes les règles métier sont des fonctions pures TypeScript testées dans `src/engine/__tests__/`.
- **Zéro Hardcoding Client :** Aucun nom de concession, marque, horaire, infomédiaire ou SLA écrit en dur dans l'UI. Tout provient de `UpyourleadsTenantConfig`.
- **Exclusion Explicite :** Ne **JAMAIS** implémenter, mentionner ni évaluer `Performance EasyCall` (pas de tracking de durée d'appel < 20s). Le gameplay Encadrant est 100 % dédié à la **Supervision des flux/souffrances** et à la **Gestion stratégique des stocks**.

## 3. Design System Fidèle Upyourleads (Tokens CSS)
- **Fond applicatif :** `#F4F5F7` | **Cartes :** `#FFFFFF` (`rounded-xl`, bordure `#E5E7EB`, ombre douce).
- **Bleu Nuit (Sidebar active & bouton `Action sur le lead`) :** `#132238` (texte blanc).
- **Rose / Magenta Signature :** `#E94E77` (`+ Commentaire`, pastille ronde `[S]` de Souffrance, compteur `Mes tâches`, boutons `Enregistrer`, `Rechercher`, flèche retour).
- **Violet Rappel :** `#9B7EDE` (bouton `Rappel`, badge `A rappeler par le vendeur`).
- **Bleu Rendez-vous :** `#5D9CEC` (bouton `Rendez-vous`).
- **Turquoise Contrôles & KPIs :** `#1496B7` (toggles `Oui/Non`, `Particulier/Pro`, `Téléphone/Email`, boutons `Parcourir le stock` et `Identifier le véhicule`, cartes KPIs à vagues du Reporting).
- **Vert Stock :** `#58C496` (badge `En stock`).

## 4. Gameplay Vendeur & E-seller (Layout Split-Screen `100vh`)
- **Zone Haute (28 % vh) — « La Rue des Infomédiaires » :**
  - Portails des infomédiaires à gauche $\rightarrow$ couloir temporel (Zones Verte / Orange / Rouge) + Salle d'Attente Sécurisée $\rightarrow$ porte *« Concurrence »* à droite.
  - Les prospects avancent selon leur `Temps restant` (piloté par la matrice `Univers × Infomédiaire`), prennent le badge rose `[S]` si SLA dépassé (ou badges `SVI` / `E-MILY`), puis **disparaissent définitivement** à 100 % (ligne verrouillée/grisée avec cadenas dans Upyourleads).
  - **Règle d'or d'interaction :** Cliquer sur un piéton en haut affiche uniquement une alerte. Le joueur **doit** le retrouver et l'ouvrir dans Upyourleads en bas pour l'intercepter. Un `Rappel` ou `RDV` futur valide met le client en Salle d'Attente ; si l'échéance est dépassée, il ressort dans la rue avec `[S]`.
- **Zone Basse (72 % vh) — Clone Interactif Upyourleads :**
  - **Sidebar :** `Tableau de bord`, `Mes tâches` (compteur rose), `Planning` (jours fermés/repos hachurés + détection de collisions), `Gestion des leads` (9 filtres + `Temps restant`), `Opportunités`, `Mes échanges`, `+ Saisie Manuelle`.
  - **Topbar :** Logo `upyourleads`, recherche globale, bouton permanent **`🚨 Client dans le hall !`** (pause & sauvegarde instantanée), jauge de Sang-Froid (`composure`), profil + cloche notifications.
  - **Fiche Lead Complète :** Header sticky (Retour rose, `Prénom Nom #ID`, statut, pastille `[S]`, `Univers | Vendeur | Concession`, et 4 CTA : `+ Commentaire`, `Rappel`, `Rendez-vous` avec mini-planning, `Action sur le lead` 10 actions dont `Transférer le lead et le rappel`, `Changer de concession`, `Clôturer en succès/échec`, `Proposition envoyée`, `Créer dans [externalCrmActionLabel]`, `Nouveau message`, `Env. vidéo présentation`, `Env. formulaire reprise`). Cartes : `INFORMATIONS CLIENT` (`Réceptivité` NC/🔥/⛅/❄️), `CAMPAGNE` & `JOURNAL DU LEAD`, `DESCRIPTION DE LA DEMANDE`, `VÉHICULE SOUHAITÉ` (`Parcourir le stock` branché sur le faux parc + `Identifier le véhicule`), `REPRISE DU VÉHICULE ACTUEL`.
- **Widget d'Appel « Écoute Active Tactique » :** Panneau non-bloquant à droite branché sur `src/presets/dialogues.ts` (8 archétypes : 3 postures commerciales au décroché avec notes éphémères, ou messagerie vocale exigeant le combo omnicanal). Évalue le respect du `MandatedCustomerJourney` de l'univers.
- **Dock « Tentations du Showroom » :** Café, Collègue bavard, Smartphone perso (mini-feed satirique), Pause parc VO + pop-ups Viennoiseries. Restaure le Sang-Froid mais verrouille Upyourleads 3.5s avec **Vortex Temporel** (+10 à +40 min simulées) pendant que la rue accélère. Bonus *« Pause Maîtrisée »* si 0 lead en péril.

## 5. Gameplay Encadrant (Supervision des Flux & Gestion des Stocks)
- **Vue Rue Multi-Couloirs :** Files temps réel par vendeur, appels SVI et Piscine.
- **Reporting des leads en concession :** Filtres globaux + switch `Tous les leads | Leads concession | Leads cellule eSeller`.
  - `Performance concessions` & `Performance individuelle` : Cartes KPIs turquoise (`Nb leads reçus`, `Taux de closing moyen`, `TPEC Vendeur`, `Leads tombés en souffrance`, `Transferts aboutis`, `Taux d'utilisation`) + tableaux (`% Effort`, `Actifs à date`, `Souffrance à date`).
  - `Performance individuelle - Souffrance` : Machine à états stricte des **5 souffrances** (`CLASSIQUE`, `SVI`, `SUR_RAPPEL`, `SUR_RDV`, `PROPOSITION`). Actions : réaffectation des leads en souffrance et coaching ciblé corrigeant les bots IA (`CHERRY_PICKER`, `STOCK_BLIND`, `OVERWHELMED`, `FOLLOWUP_HOARDER`, `PROTOCOL_SKIPPER`).
  - `Prise en charge des leads` (`< 30 min`, `< 1h`, `< 2h`, `+ de 2h`) & `Traitement des SVI`.
- **Pilotage du Parc (`Performance des stocks`) :** Filtres (`Statut`, `Marques`, `Energies`), `Statistiques globales` (VO/VN/VD `% voiture sans lead`) et `Liste des véhicules` issue du faux parc généré (`Nbre de jours en stock`, `Nb leads associés`). Action tactique **« 🔥 Priorité Déstockage »** sur les véhicules > 180j sans lead (économise 12 €/j de frais financiers simulés quand un vendeur y associe un prospect via `Parcourir le stock`).
- **Admin `Concessions` & `Modifier une Concession` :** Horaires Lun-Dim (gèlent le SLA hors ouverture), switch Piscine `Afficher les informations du véhicule pour les vendeurs sur les leads non affectés` (stoppe l'écrémage), et **E-MILY** (interception SVI, validation interdisant tout `?` dans la phrase d'accroche).

## 6. Paramétrage CSM (`/studio`) & Faux Parc Auto-Généré
- **Le stock n'est JAMAIS connecté ni importé par le CSM.**
- Dans `/studio`, le CSM paramètre exclusivement **4 dimensions métier** (+ équipe) :
  1. **Concessions & Marques :** Nom, District, Marques distribuées, Univers ouverts (`Univers neuf`, `Univers occasion`, `Univers atelier`, `Univers pro (multi-projet)`, `Univers autre`), horaires, piscine, E-MILY.
  2. **Infomédiaires (par Type) & SVI :** Classés en `Flux Constructeur`, `Label VO Constructeur`, `Portail Annonceur`, `Digital Groupe / Site Web`, `Téléphone / SVI`. Bloc **SVI** paramétrable (`svi.enabled`, menu vocal, routage touches $\rightarrow$ Univers / `CONCESSION` ou `ESELLER`, déclenchement `Souffrance SVI`, interception E-MILY).
  3. **Matrice des Temps de Souffrance (`Univers × Infomédiaire`) :** Délai avant `[S]` et délai avant évaporation par couple, plus délais de suivi (`SUR_RAPPEL`, `SUR_RDV`, `PROPOSITION`) par univers.
  4. **Parcours Client Donneurs d'Ordres (`MandatedCustomerJourney` par Univers) :** Checklist obligatoire (champs requis, essai imposé VN, vidéo/formulaire reprise VO, tentatives min avant clôture échec, push `externalCrmActionLabel` avant succès).
- **Générateur de Faux Parc (`src/engine/synthetic-stock-generator.ts`) :** Génère automatiquement un parc déterministe (`seed`) VN/VD/VO lié aux marques des concessions (~75 % sans lead, ~35 % > 180j, pièges « vendu ce matin ») connecté aux leads entrants.

## 7. Plateforme Périphérique (« Outer Loop »)
- **3 Portails :**
  1. **CSM (`/admin` & `/studio`) :** Auth CSM, cycle de vie cohorte (`DRAFT` $\rightarrow$ `LIVE` $\rightarrow$ `FROZEN` $\rightarrow$ `ARCHIVED`), Kit de lancement (QR Code SVG + texte d'invitation), **Live Onboarding Monitor** (`/studio/[slug]/live` avec reset PIN).
  2. **Joueurs (`/play/[slug]`) :** Connexion 10s (Concession $\rightarrow$ Nom $\rightarrow$ PIN 4 chiffres en cookie signé), bouton poste partagé, bouton permanent `🚨 Client dans le hall !`, Hub `/play/[slug]/hub` (badges, conseils perso, Coupe Inter-Concessions).
  3. **Direction (`/report/[slug]`) :** Protégé par `executivePasscode`, filtre par site, export PDF A4 (`@media print`), switch RGPD/CSE `anonymizeExecutiveReport`.
- **Télémétrie Offline-First (`src/lib/telemetry-client.ts`) :** Buffer `localStorage`, batching 10s vers `POST /api/telemetry/batch` (UUID idempotent) + flush `navigator.sendBeacon` sur fermeture d'onglet ou pause d'urgence.
- **3 Dashboards :** Hub Joueur, Rapport Exécutif Direction (Adoption, ROI financier leads + stock, Matrice 2×2 Vente × Outil, Score de Conformité Donneurs d'Ordres par Univers, Fiches Coaching 1-to-1) et Méta-Dashboard CSM (`/admin/insights` + Benchmark National).

## 8. Discipline de Vérification Obligatoire
À la fin de chaque jalon, exécute systématiquement :
`pnpm typecheck && pnpm test && pnpm build`
Corrige toute erreur avant de rendre la main.

## 9. Corrections et décisions postérieures à la Master Spec (prévalent sur les sections 1 à 8)

### SVI et E-MILY (redéfinis par Flo le 11/12/2026, commit 6cb1c99)
Les mentions de la Master Spec sur le SVI (menu vocal, routage par touches vers `CONCESSION`/`ESELLER`, type `Téléphone / SVI`) et sur « E-MILY (interception SVI) » sont **remplacées** par :
- **SVI** : rattaché à certains infomédiaires (`config.svi[] = { id, label, phoneNumber, infomediaryIds, sufferingMinutes }`). Les leads de ces infomédiaires arrivent **coordonnées masquées** ; le vendeur doit contacter le client via le SVI pour y accéder (`lead.svi = { sviId, coordinatesUnlocked, unlockedAt }`, `visibleClient()`). Seul un appel SVI abouti (`JOINT`) débloque les coordonnées et résout la souffrance SVI (choix non confirmé par Flo). Preset PACA : LeBonCoin et La Centrale. Le type d'infomédiaire `TELEPHONE_SVI` n'existe plus.
- **E-MILY** : callbot de débordement en concession, indépendant du SVI. Il décroche les appels non décrochés et crée des leads (infomédiaire de type `CALLBOT_DEBORDEMENT`, référencé par `concession.emily.infomediaryId` ; `lead.emily = { qualified, summary }`) que les vendeurs traitent ensuite. Réglage par univers : `AUCUNE`, `PRISE_DE_MESSAGE`, `QUALIFICATION_COMPLETE`. Phrase d'accroche avec `?` = réceptivité dégradée. Un lead E-MILY fuit deux fois moins vite.

### Façon de travailler avec Flo
Réponses directes en français, sans remplissage. Ne rien inventer ; dire « je ne sais pas » ; signaler toute incertitude. Prouver chaque résultat par la sortie réelle des commandes. Pour chaque jalon : plan concis d'abord. Demande vague : une seule question de clarification.

### Réalité technique actuelle
- TypeScript épinglé `~5.9` (pnpm installe TS 7 par défaut). zod 4 (`z.iso.datetime`, `z.partialRecord`). drizzle-orm 0.45, vitest 5 + `@vitest/coverage-v8` (`pnpm test:coverage`), PGlite pour tester l'adaptateur Postgres, zustand 5.
- **Installés** : Tailwind CSS v4, lucide-react, framer-motion, @playwright/test (config + e2e/smoke.spec.ts). shadcn/ui via components.json.
- Tests de garde : `src/__tests__/no-easycall.test.ts` et `src/engine/__tests__/purity.test.ts`.
- `.claude/skills/` : `game-ui-ux`, `game-feel`, `dialogue-systems` (Apache-2.0).

### Interprétations validées ou déléguées par Flo
Économie de portage = jours en stock × 12 € ; délai de prise en charge en minutes calendaires ; univers PRO ↔ ligne E-MILY « Personnalisé » (hypothèse) ; après la Salle d'Attente, badge [S] au seuil `followUpMinutes` ; prix VN du générateur approximatifs ; égalités d'axes de coaching départagées par ordre alphabétique ; fiche école #3918279 = CLASSIQUE (27/01) puis SUR_RAPPEL (30/01). Les noms et coordonnées des captures sont remplacés par du fictif dans les presets ; les captures (données réelles) ne sortent pas du dépôt privé.

Incertitudes : menu « Action sur le lead » = 9 actions sur la capture `(6)` contre 10 dans la spec ; badges univers VA/CUSTOM non légendés ; matrice de souffrance, parcours donneurs d'ordres et options E-MILY autres que « Pas de prise en charge » non visibles sur les captures, donc inventés. Couleurs mesurées sur les captures légèrement différentes des tokens de la section 3 (ex. sidebar `#162C47`, rose `#E8567A`, violet `#9F88BD`, turquoise `#21ABCC`, fond `#F2F2F2`) : la section 3 fait foi sauf décision contraire de Flo.

### État des jalons
- Jalon 1 ✅ : schémas Zod, Drizzle, storage adapter, presets.
- Jalon 2 ✅ : moteur headless `src/engine/`, couverture 100 %. (227 tests en tout)
- Jalon 3 ✅ : split-screen joueur (store Zustand, `/play/[slug]`, rue des infomédiaires, dock tentations, clone Upyourleads, widget d'appel).
- Jalon 4 ✅ : interface Encadrant (ReportingView 5 onglets, StockView, AdminConcessionView, ManagerView, switch Vendeur/Encadrant). Toasts feedback, Rappel/RDV fonctionnels, détection évaporation.
- Jalon 5 ✅ : `/studio/[slug]` 5 onglets (Concessions, Infomédiaires, Matrice, Parcours DO, Équipe). `/play/[slug]/hub` Hub Joueur. MissionBriefingOverlay.
- Jalon 6 ✅ : `src/lib/telemetry-client.ts` offline-first. `POST /api/telemetry/batch`. `/report/[slug]` Rapport Direction (PDF). `/admin/insights` Méta-Dashboard CSM. 10 tests télémétrie.
- **Déploiement** (en attente action Flo) : créer projet Supabase région Paris → `DATABASE_URL` Transaction Pooler port 6543 → `pnpm drizzle-kit push` → push GitHub → Vercel (env vars : `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CSM_DEV_PASSCODE`).
