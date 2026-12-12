# Guide d'Exécution Étape par Étape — Upyourleads RPG Training Simulator

Ce document contient **tout ce que Claude Code doit savoir** ainsi que **tous les prompts prêts à copier-coller** dans l'ordre exact pour construire l'application de A à Z dans votre dossier `~/Desktop/RPG FORMATION`.

---

## 1. Récapitulatif de tout ce que Claude Code doit savoir (Règles Inviolables)

* **Référence maître :** Le fichier `CLAUDE.md` à la racine du projet et les 18 captures d'écran dans `docs/screenshots/` (sans la capture EasyCall).
* **Exclusion absolue :** Ne **JAMAIS** implémenter, mentionner ni évaluer `Performance EasyCall` (pas de tracking de durée d'appel < 20s). Le rôle Encadrant est 100 % centré sur la **Supervision des flux / 5 souffrances** et la **Gestion stratégique des stocks**.
* **Stack stricte :** Next.js 15 (App Router), React 19, TypeScript strict, Tailwind CSS, `shadcn/ui`, `lucide-react`, `framer-motion`, `zod`, `zustand` (persist), PostgreSQL (Supabase) + `drizzle-orm` (avec **fallback `localStorage` automatique** si la DB n'est pas connectée), `vitest`, `@playwright/test`, `pnpm`.
* **Zéro `<canvas>` :** Interdiction de Phaser, PixiJS, Unity ou `<canvas>`. Toute la scène 2D (*Rue des Infomédiaires*) et l'UI sont en **React DOM + Framer Motion**.
* **Moteur Headless Pur (`src/engine/`) :** Zéro import `react`, `next` ou DOM dans `src/engine/`. 100 % couvert par Vitest (`src/engine/__tests__/`).
* **Zéro Hardcoding Client :** Tout provient de `UpyourleadsTenantConfig` (Zod).
* **Paramétrage CSM (`/studio`) & Faux Parc Auto-Généré :** Le stock n'est **jamais** connecté ni importé. Le CSM paramètre 4 blocs (+ équipe) : Concessions/Marques/Univers, Infomédiaires par type + **SVI** (routage vocal + interception **E-MILY**), Matrice des temps de souffrance (`Univers × Infomédiaire`), et Parcours Donneurs d'Ordres par Univers. Le moteur génère automatiquement un faux parc déterministe (`seed`) lié aux marques et aux leads.
* **Design System Upyourleads :** Fond `#F4F5F7` | Cartes `#FFFFFF` | Bleu Nuit `#132238` | Rose `#E94E77` (`+ Commentaire`, `[S]`, `Mes tâches`) | Violet `#9B7EDE` (`Rappel`) | Bleu `#5D9CEC` (`Rendez-vous`) | Turquoise `#1496B7` (toggles, `Parcourir le stock`, KPIs) | Vert `#58C496` (`En stock`).

---

## 2. Les 3 Réflexes d'Or dans Claude Code

1. **Plan Mode (`Shift + Tab`) :** Activez-le au début de chaque jalon pour valider le plan avant que Claude n'écrive les fichiers.
2. **Hygiène entre chaque jalon :** Exécutez toujours un `git commit` puis tapez `/clear` dans Claude Code avant d'envoyer le prompt du jalon suivant (cela garde le contexte frais et rapide).
3. **Vérification systématique :** Ne passez jamais au jalon suivant tant que `pnpm typecheck && pnpm test && pnpm build` n'est pas 100 % vert.

---

## Étape 0 : Prompt de Diagnostic Initial

Envoyez ce prompt dès l'ouverture de Claude Code dans `~/Desktop/RPG FORMATION` :

```text
Fais un état des lieux rapide du dépôt actuel :
1. Vérifie la présence de CLAUDE.md, .env.local, docs/screenshots/ et des fichiers dans src/.
2. Lance `pnpm typecheck && pnpm test` (si package.json existe déjà) et dis-moi exactement où nous en sommes dans les 6 jalons.
```

---

## Jalon 1 : Bootstrap, Schémas Zod & Presets

**Prompt à copier-coller :**
```text
Lis intégralement CLAUDE.md, src/schemas/upyourleads-config.ts (s'il existe), src/db/schema.ts et src/presets/dialogues.ts.
Nous démarrons le **Jalon 1 : Fondations, Contrats de Données & Presets**.

1. Initialise proprement le projet Next.js 15 dans ce répertoire (sans écraser CLAUDE.md, .env.local ni docs/screenshots/) avec pnpm, Tailwind CSS, shadcn/ui, lucide-react, framer-motion, zustand, zod, drizzle-orm et vitest.
2. Assure-toi que `src/schemas/upyourleads-config.ts` (`UpyourleadsTenantConfigSchema`) contient bien : Concessions (marques, univers, horaires, piscine, E-MILY), Infomédiaires par type + bloc **SVI**, Matrice des temps de souffrance (`Univers × Infomédiaire`), Parcours Donneurs d'Ordres par univers, Profil de faux parc synthétique (stock non connecté), Équipe (avec archétypes IA) et `TelemetryEventSchema`.
3. Crée `src/schemas/lead-state.ts` modélisant l'état complet d'une fiche lead Upyourleads, son journal d'événements horodatés, ses rappels/RDV, son lien avec le faux parc généré, son éventuel routage SVI / pré-qualification E-MILY, et l'état de son piéton dans la Rue des Infomédiaires.
4. Crée `src/db/schema.ts` (5 tables Drizzle : `tenant_configs`, `deployment_cohorts`, `cohort_players`, `telemetry_logs`, `telemetry_sync_batches`) et un repository hybride `src/lib/storage-adapter.ts` qui utilise Drizzle/Postgres si DATABASE_URL est joignable et bascule automatiquement sur LocalStorage/mémoire sinon.
5. Crée/vérifie les presets dans `src/presets/` :
   - `dialogues.ts` : Les 8 archétypes clients (reprise surévaluée, annonce vendue/rebond stock, chasseur de remise, répondeur, transfert inter-concession, acheteur distance en visio, fin de LOA, erreur atelier).
   - `plaque-paca-detox.ts` : Groupe Chopard (Citroën Grasse, Peugeot Carpentras, Peugeot Orange), infomédiaires par type dont 1 avec SVI actif, matrice de souffrance, parcours VN/VO, profil de faux parc synthétique, équipe mixte avec archétypes IA, et portefeuille initial contenant la fiche #3918279 Gilles Gros en double souffrance sur rappel.
   - `onboarding-junior.ts` : Concession mono-site progressive.
6. Écris les tests Vitest validant les schémas et presets, puis exécute `pnpm typecheck && pnpm test`.
```

**Après validation :**
```bash
git add . && git commit -m "feat: jalon 1 bootstrap, schemas and presets"
```
Puis tapez `/clear` dans Claude Code.

---

## Jalon 2 : Le Moteur Headless Pur en TDD (`src/engine/`)

**Prompt à copier-coller :**
```text
Le Jalon 1 est validé. Nous passons au **Jalon 2 : Le Moteur de Simulation Headless en TDD (`src/engine/`)**.

Rappel strict : **aucun import `react`, `next` ou DOM** n'est autorisé dans `src/engine/`. Tout doit être écrit en fonctions pures TypeScript, testées à 100 % dans `src/engine/__tests__/` avec Vitest. Aucune référence à EasyCall.

Développe et teste les modules suivants :
1. `clock-and-schedule.ts` : Horloge simulée multi-jours (Vendredi -> Saut nocturne pénalisant les fiches ouvertes sans tâche future -> Samedi -> Lundi), gel du SLA hors horaires d'ouverture concession, détection des collisions de planning et des rappels/RDV posés sur jours hachurés/repos.
2. `synthetic-stock-generator.ts` : Dictionnaire des 20 marques auto françaises + génération déterministe (`seed`) du faux parc VN/VD/VO relié aux concessions configurées par le CSM (~75 % sans lead, ~35 % > 180 jours, reprises multi-marques VO, et véhicules marqués `isJustSoldTrap` pour déclencher le rebond stock).
3. `infomediary-street.ts` : Avancée des prospects (0 % -> 100 %) pilotée par `souffranceMatrix` (`Univers × Infomédiaire`), machine à états stricte des **5 souffrances** (`CLASSIQUE`, `SVI`, `SUR_RAPPEL`, `SUR_RDV`, `PROPOSITION`), arrêt à l'ouverture, Salle d'Attente Sécurisée sur Rappel/RDV futur, retour en rue avec badge `[S]` sur échéance dépassée, évaporation irréversible à 100 %, et gestion SVI + interception E-MILY (pénalité si `?` dans la phrase d'accroche).
4. `stock-matcher.ts` & `journey-compliance.ts` : Compatibilité prospect/faux parc, incrément de `associatedLeadsCount`, calcul des frais financiers économisés (12 €/j sur > 180j ou "Priorité Déstockage"), transfert inter-concession, et évaluation stricte du `MandatedCustomerJourney` par univers.
5. `showroom-distractions.ts` : Jauge de Sang-Froid (`composure`), 5 tentations du showroom avec mécanique de Vortex Temporel accélérant la rue, et bonus "Pause Maîtrisée" si 0 lead en danger.
6. `team-bots.ts`, `reporting-aggregator.ts`, `telemetry.ts` et `executive-insights.ts` : Simulation des bots (`CHERRY_PICKER`, `STOCK_BLIND`, `OVERWHELMED`, `FOLLOWUP_HOARDER`, `PROTOCOL_SKIPPER`), agrégation temps réel de tous les tableaux Encadrant et calcul de la Matrice 2x2 + ROI financier + Conformité Donneurs d'Ordres pour la Direction.

Exécute `pnpm typecheck && pnpm test` jusqu'à obtenir 100 % de réussite.
```

**Après validation :**
```bash
git add . && git commit -m "feat: jalon 2 headless simulation engine"
```
Puis tapez `/clear` dans Claude Code.

---

## Jalon 3 : Écran Split-Screen Joueur (Rue des Infomédiaires + Clone Vendeur)

**Prompt à copier-coller :**
```text
Le Jalon 2 est validé. Nous passons au **Jalon 3 : L'Écran Split-Screen Joueur (`/play/[slug]`)**.

Inspecte attentivement les captures d'écran vendeur dans `docs/screenshots/` pour reproduire l'ergonomie et les couleurs exactes d'Upyourleads. Zéro `<canvas>` : tout est en **React DOM + Framer Motion**.

1. **Store Zustand (`src/store/game-store.ts`)** : Connecte `src/engine/`, intègre `persist` et la sauvegarde instantanée `emergencyPauseAndSave` (bouton `🚨 Client dans le hall !`).
2. **Accès 10 Secondes (`/play/[slug]`)** : Choix concession -> clic nom pré-chargé -> PIN 4 chiffres, bouton "Changer de vendeur (poste partagé)" et Leaderboard Inter-Concessions.
3. **Layout Split-Screen `100vh` sans scroll global** :
   - **Barre RPG Supérieure** : Concession active, Horloge (Pause/x1/x2), Commission €, Jauge de Sang-Froid, switch démo Vendeur/Encadrant, bouton rouge `🚨 Client dans le hall !`.
   - **Zone Haute (28 % vh) — `src/components/digital-street/`** : Portails infomédiaires à gauche, zones Verte/Orange/Rouge, piétons animés Framer Motion (bulles, badge `SVI`/`E-MILY`, pastille rose `[S]`), Salle d'Attente Sécurisée, Porte Concurrence avec évaporation. Cliquer sur un piéton affiche uniquement une alerte invitant à le retrouver dans Upyourleads en bas.
   - **Dock « Tentations du Showroom »** : Café, Collègue bavard, Smartphone (mini-feed satirique), Pause parc VO, pop-up Viennoiseries (verrouille l'UI 3.5s pendant que la rue accélère).
   - **Zone Basse (72 % vh) — `src/components/upyourleads-ui/` (Clone Vendeur)** : Topbar, Sidebar bleu nuit (`Mes tâches` avec compteur rose), `Gestion des leads` (9 filtres + `Temps restant` + lignes évaporées verrouillées), `Opportunités`, `Planning` hebdo hachuré (alertes collisions), et `LeadDetailView` complète (Header sticky 4 CTA : `+ Commentaire`, `Rappel`, `Rendez-vous` + mini-planning, `Action sur le lead` 10 actions ; `INFORMATIONS CLIENT` avec `Réceptivité` ; `JOURNAL DU LEAD` ; `DESCRIPTION` toggles turquoise ; `VÉHICULE SOUHAITÉ` avec modale `Parcourir le stock` branchée sur le faux parc ; `REPRISE` ; Widget d'appel Écoute Active branché sur `src/presets/dialogues.ts`).

Exécute `pnpm typecheck && pnpm test && pnpm build`.
```

**Après validation :** Testez `pnpm dev` sur `http://localhost:3000/play/plaque-paca-detox`, puis :
```bash
git add . && git commit -m "feat: jalon 3 digital street and seller upyourleads simulator"
```
Puis tapez `/clear` dans Claude Code.

---

## Jalon 4 : Modules Encadrant (Supervision des 5 Souffrances, Stocks & Admin)

**Prompt à copier-coller :**
```text
Le Jalon 3 est validé. Nous passons au **Jalon 4 : Expérience Encadrant (Supervision des Flux & Gestion des Stocks)**.

Inspecte les captures Encadrant/Admin dans `docs/screenshots/` (sans aucune référence à EasyCall) et développe :
1. **Vue Multi-Couloirs** dans la Rue des Infomédiaires en haut (files par vendeur, appels SVI et Piscine).
2. **Module `Reporting des leads en concession`** :
   - Filtres globaux + pilules `Tous les leads | Leads concession | Leads cellule eSeller`.
   - `Performance concession` : sous-onglets `Performance concessions`, `Performance individuelle` (cartes turquoise à vagues + tableaux), `Performance individuelle - Souffrance` (5 colonnes strictes : Classique, SVI, sur rappel, sur RDV, proposition + actions "Réaffecter les leads en souffrance" et "Coacher ce vendeur" corrigeant son archétype IA), `Prise en charge des leads` (`<30m`, `<1h`, `<2h`, `+2h`) et `Traitement des SVI`.
   - `Performance des stocks` : filtres (`Statut`, `Marques`, `Energies`), `Statistiques globales` (VO/VN/VD `% voiture sans lead`) et `Liste des véhicules` du faux parc généré (`Nbre de jours en stock`, `Nb leads associés`) avec bouton tactique **"🔥 Priorité Déstockage"**.
3. **Module `Concessions` & `Modifier une Concession`** : Liste par District avec badges univers, édition live des `Horaires` (gèlent le SLA hors ouverture), du switch Piscine `Afficher les informations du véhicule pour les vendeurs sur les leads non affectés` (stoppe l'écrémage `CHERRY_PICKER`), et d'`E-MILY` (validation interdisant tout `?`).

Exécute `pnpm typecheck && pnpm test && pnpm build`.
```

**Après validation :**
```bash
git add . && git commit -m "feat: jalon 4 manager supervision and stock modules"
```
Puis tapez `/clear` dans Claude Code.

---

## Jalon 5 : Studio CSM (`/studio`) & Campagne 3 Missions

**Prompt à copier-coller :**
```text
Le Jalon 4 est validé. Nous passons au **Jalon 5 : Game Master Studio CSM (`/studio`) & Campagne 3 Missions**.

1. **Interface `/studio` (sans aucun import de stock réel)** en 5 onglets :
   - Onglet 1 `Concessions & Marques` : nom, district, marques, univers ouverts, horaires, piscine, E-MILY + bouton **"Prévisualiser le faux parc auto-généré"**.
   - Onglet 2 `Infomédiaires & SVI` : ajout/édition par type (`Flux Constructeur`, `Label VO Constructeur`, `Portail Annonceur`, `Digital Groupe / Site Web`, `Téléphone / SVI`), poids de trafic, et bloc **SVI** (menu vocal, routage touches -> Univers / `CONCESSION` ou `ESELLER`, Souffrance SVI, interception E-MILY).
   - Onglet 3 `Matrice des Temps de Souffrance` : grille croisée `Univers × Infomédiaire` (délai avant `[S]` et avant disparition) + seuils de suivi (`SUR_RAPPEL`, `SUR_RDV`, `PROPOSITION`).
   - Onglet 4 `Parcours Donneurs d'Ordres` : checklist contractuelle par univers (champs obligatoires, essai VN, vidéo/formulaire reprise VO, tentatives min avant clôture échec, push CRM externe avant succès).
   - Onglet 5 `Équipe & Mode` : liste collaborateurs (import CSV équipe optionnel), mode `ONBOARDING_JUNIOR` vs `DETOX_SENIOR`, export/import JSON et bouton "Tester en direct".
2. **Sélecteur des 3 Missions Scénarisées (8-10 min)** avec briefing et débriefing animé :
   - Mission 1 (Vendeur Onboarding) : "Dompter la Rue Digitale, Respecter le Parcours Donneur d'Ordres & Vendre le RDV".
   - Mission 2 (Vendeur Detox Senior) : "Sauvetage de la Fiche #3918279, Rebond sur le Faux Parc & Résistance aux Tentations du Hall".
   - Mission 3 (Encadrant Plaque) : "Opération Zéro Souffrance (dont SVI/E-MILY) & Dégel des VO sans Lead".

Exécute `pnpm typecheck && pnpm test && pnpm build`.
```

**Après validation :**
```bash
git add . && git commit -m "feat: jalon 5 csm studio and 3 scripted missions"
```
Puis tapez `/clear` dans Claude Code.

---

## Jalon 6 : Industrialisation SaaS (Auth 3 Portails, Télémétrie & Dashboards)

**Prompt à copier-coller :**
```text
Le Jalon 5 est validé. Nous passons au **Jalon 6 : Infrastructure Périphérique ("Outer Loop"), Télémétrie & Rapport Direction**.

1. **Authentification à 3 Portails & Poste Partagé** :
   - Garde CSM sur `/studio` et `/admin` (code maître `CSM_DEV_PASSCODE` en dev / Supabase Auth).
   - Session Joueur par cookie signé sur `/play/[slug]` (PIN 4 chiffres, poste partagé, option retardataire `allowSelfRegistration`, et Hub `/play/[slug]/hub` avec badges, conseils perso avant Go-Live et Coupe Inter-Concessions).
   - Accès Direction sécurisé par `executivePasscode` sur `/report/[slug]` avec filtre par concession et toggle RGPD/CSE `anonymizeExecutiveReport`.
2. **Ops CSM & Kit de Lancement** :
   - Cycle de vie cohorte (`DRAFT` -> `LIVE` -> `FROZEN` -> `ARCHIVED`) + **Kit de Lancement** générant un QR Code SVG téléchargeable/imprimable + message d'invitation prêt à copier.
   - **Live Onboarding Monitor** (`/studio/[slug]/live`) : suivi en direct des joueurs connectés, avancement par mission, erreurs chaudes de la salle et bouton "Réinitialiser le PIN".
3. **Télémétrie Offline-First & Dashboards (`/report/[slug]` & `/admin/insights`)** :
   - `src/lib/telemetry-client.ts` : file `localStorage` offline-first, batching 10s vers `POST /api/telemetry/batch` (UUID idempotent) et flush `navigator.sendBeacon` sur fermeture d'onglet ou clic sur `🚨 Client dans le hall !`.
   - `/report/[slug]` avec CSS `@media print` propre pour export PDF A4 (et jeu de données démo "Cohorte Plaque PACA - 14 participants") : Taux d'adoption, Matrice 2x2 interactive des vendeurs, Score de Conformité Standards Donneurs d'Ordres par Univers, Chiffrage € (marge sauvée vs évaporée + frais de stock libérés), Top 5 frictions et Fiches coaching 1-to-1.
   - `/admin/insights` : Méta-Dashboard CSM multi-groupes + Benchmark National.
4. Écris les tests unitaires Vitest (file télémétrie idempotente, anonymisation RGPD) et un test E2E Playwright (`/studio` -> `/play/plaque-paca-detox` -> `/report/plaque-paca-detox`), puis exécute `pnpm typecheck && pnpm test && pnpm build`.
```

**Après validation :**
```bash
git add . && git commit -m "feat: jalon 6 outer loop auth, telemetry and executive dashboards"
```

---

## Étape Finale : Mise en Production (Supabase + Vercel)

1. **Base de données Supabase :** Créez un projet sur `supabase.com` (région *Europe West - Paris*), copiez l'URL **Transaction Pooler (port 6543)** dans `.env.local` (`DATABASE_URL`), puis lancez :
   ```bash
   pnpm drizzle-kit push
   ```
2. **Déploiement Vercel :** Poussez le dépôt sur GitHub (privé), importez-le sur `vercel.com`, renseignez `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` et `CSM_DEV_PASSCODE`, puis cliquez sur **Deploy**.