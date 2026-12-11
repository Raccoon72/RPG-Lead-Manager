# Upyourleads RPG Training Simulator

Simulateur d'entraînement (jeu de rôle commercial) pour les vendeurs automobiles qui utilisent le LMS Upyourleads. Le joueur traite des leads dans un clone fidèle de l'interface vendeur Upyourleads pendant qu'une « Rue des Infomédiaires » montre les clients qui attendent, souffrent puis partent à la concurrence.

Repo : https://github.com/Raccoon72/RPG-Lead-Manager (branche `main`).

## Façon de travailler avec Flo

- Répondre en français, directement, sans formules creuses ni résumé final.
- Ne rien inventer ni approximer. Si une information manque, le dire ; si elle est incertaine, le signaler explicitement.
- Toujours prouver un résultat par la sortie réelle des commandes (`pnpm typecheck`, `pnpm test`, `pnpm build`, couverture).
- Pour chaque jalon : proposer d'abord un plan concis, puis implémenter, puis valider.
- Demande vague : poser UNE seule question de clarification.

## Règles absolues

1. **Aucune référence à EasyCall**, nulle part (code, tests, docs, commentaires, noms). Le module d'appels de la capture `(25)` est hors périmètre. Le test `src/__tests__/no-easycall.test.ts` le vérifie.
2. **Zéro valeur codée en dur** : concessions, infomédiaires, SVI, E-MILY, matrice de souffrance, parcours donneurs d'ordres, équipe, ROI, libellés de connecteur… tout vient de `UpyourleadsTenantConfig` (`src/schemas/upyourleads-config.ts`) et des presets.
3. **Moteur headless pur** : aucun import `react`, `next`, `node:` ni globale DOM (`window`, `document`, `localStorage`, `navigator`…) dans `src/engine/`. Fonctions pures TypeScript uniquement. Le test `src/engine/__tests__/purity.test.ts` le vérifie.
4. **TDD et couverture 100 %** de `src/engine/` (statements, branches, functions, lines) via `pnpm test:coverage`.
5. **Données personnelles** : les presets utilisent des noms et coordonnées fictifs. Les captures de `docs/screenshots/` contiennent des données réelles : ne jamais les publier hors du dépôt privé.
6. Pas de `<canvas>` pour l'interface : React DOM + Framer Motion (Jalon 3).

## Commandes

```bash
pnpm install
pnpm dev                 # http://localhost:3000
pnpm typecheck           # tsc --noEmit
pnpm test                # vitest run
pnpm test:coverage       # couverture v8 de src/engine
pnpm build
```

Validation attendue avant de livrer : `pnpm typecheck && pnpm test && pnpm build`.

## Stack (versions réellement installées)

Next 15.5, React 19, TypeScript **épinglé ~5.9** (pnpm installe TS 7 par défaut, ne pas monter), zod 4 (`z.iso.datetime`, `z.partialRecord`, `z.uuid`, `superRefine` avec `code: "custom"`), drizzle-orm 0.45 + postgres, vitest 5 + `@vitest/coverage-v8`, `@electric-sql/pglite` pour tester l'adaptateur Postgres, zustand 5. Tailwind, shadcn et Framer Motion ne sont pas encore installés.

## Architecture

- `src/schemas/` : contrats Zod.
  - `upyourleads-config.ts` : `UpyourleadsTenantConfig` (concessions, horaires, piscine, E-MILY, infomédiaires, SVI, matrice de souffrance, parcours `MandatedCustomerJourney`, stock synthétique, équipe et archétypes de bots, ROI, `TelemetryEventSchema`).
  - `lead-state.ts` : `LeadState` (fiche lead complète + état du piéton, souffrance, SVI, E-MILY, `isAccessibleInLms`).
  - `dialogue.ts`, `scenario-preset.ts`, `common.ts`.
- `src/db/schema.ts` + `drizzle/` : 5 tables PostgreSQL.
- `src/lib/storage-adapter.ts` : PostgreSQL si `DATABASE_URL` est joignable, sinon localStorage, sinon mémoire.
- `src/presets/` : 8 archétypes de dialogue (`dialogues.ts`), preset `plaque-paca-detox` (Citroën Grasse, Peugeot Carpentras, Peugeot Orange, fiche école #3918279), preset `onboarding-junior` (mono-site).
- `src/engine/` : moteur de simulation headless.
  - `clock-and-schedule.ts` : horloge multi-jours (pause, vitesse), minutes ouvrées, saut de nuit, collisions et jours fermés/repos.
  - `synthetic-stock-generator.ts` + `random.ts` : faux parc déterministe par graine (20 marques).
  - `infomediary-street.ts` : rue des infomédiaires, machine à états des 5 souffrances, SVI de mise en relation, leads E-MILY, Salle d'Attente Sécurisée, évaporation.
  - `stock-matcher.ts`, `journey-compliance.ts`, `showroom-distractions.ts`, `team-bots.ts`, `reporting-aggregator.ts`, `telemetry.ts`, `executive-insights.ts`, `lead-ops.ts`.
- `src/app/` : app Next minimale.
- `.claude/skills/` : skills `game-ui-ux`, `game-feel`, `dialogue-systems` (Apache-2.0, voir README du dossier).

## Glossaire métier

- **Souffrance** : 5 types `CLASSIQUE`, `SVI`, `SUR_RAPPEL`, `SUR_RDV`, `PROPOSITION`. Machine à états stricte : NONE → un type ; un type → NONE uniquement (changer de type impose une résolution). Priorité de détection : SVI > SUR_RDV > SUR_RAPPEL (rappels PLANIFIE seulement) > PROPOSITION > CLASSIQUE. Le chrono est gelé hors horaires d'ouverture.
- **SVI** : rattaché à certains infomédiaires (`config.svi[].infomediaryIds`). Leurs leads arrivent coordonnées masquées ; le vendeur doit appeler le client via le numéro SVI. Seul un appel SVI abouti (`JOINT`) débloque les coordonnées et résout la souffrance SVI (choix non confirmé par Flo). Preset PACA : LeBonCoin et La Centrale.
- **E-MILY** : callbot de débordement de la concession. Il décroche les appels que personne ne prend et crée des leads (infomédiaire de type `CALLBOT_DEBORDEMENT`, référencé par `concession.emily.infomediaryId`) que les vendeurs traitent ensuite. Réglage par univers : `AUCUNE`, `PRISE_DE_MESSAGE`, `QUALIFICATION_COMPLETE`. Une phrase d'accroche contenant « ? » dégrade la réceptivité. Un lead E-MILY fuit deux fois moins vite.
- **Piscine** : leads non affectés ; le switch « Afficher les informations du véhicule » permet ou empêche l'écrémage.
- **Salle d'Attente Sécurisée** : un rappel ou RDV futur valide arrête le piéton jusqu'à l'échéance.
- **Évaporation** : progression du piéton à 100 % → lead `EVAPORE`, `isAccessibleInLms = false` (verrouillé, irréversible).

## Décisions et interprétations (validées ou déléguées par Flo)

- Économie de portage = jours en stock × 12 € (véhicules > 180 jours ou en Priorité Déstockage).
- Délai de prise en charge mesuré en minutes calendaires.
- Univers PRO ↔ ligne E-MILY « Personnalisé » (hypothèse).
- Après la Salle d'Attente, le badge [S] n'apparaît qu'au seuil `followUpMinutes`.
- Prix VN des 20 marques du générateur : approximatifs.
- Égalités de sévérité des axes de coaching départagées par ordre alphabétique.
- Fiche école #3918279 : souffrance CLASSIQUE (27/01) puis SUR_RAPPEL (30/01).

Incertitudes connues : menu « Action sur le lead » = 9 actions sur la capture (la spec en annonce 10) ; badges univers VA/CUSTOM non légendés ; matrice de souffrance, parcours donneurs d'ordres et options E-MILY autres que « Pas de prise en charge » non visibles sur les captures, donc inventés.

## Design tokens Upyourleads (relevés sur les captures)

Couleurs mesurées par échantillonnage des PNG de `docs/screenshots/` (`(5)` fiche lead, capture principale pour sidebar et topbar). À reconfirmer à l'œil sur les captures.

| Rôle | Hex |
|---|---|
| Sidebar / bouton « Action sur le lead » (bleu nuit) | `#162C47` mesuré (`#132238` dans la spec de Flo) |
| Rose : flèche retour, pastille [S], compteur Mes tâches | `#E8567A` |
| Bouton `+ Commentaire` | `#E75575` |
| Violet : badge statut, bouton `Rappel`, badges du journal | `#9F88BD` |
| Bleu : bouton `Rendez-vous` | `#6EAADB` |
| Turquoise : toggles actifs, sélecteur NC actif, flèches de select | `#21ABCC` |
| Turquoise clair : toggles inactifs, pastilles de demande | `#DEF3F8` |
| Liens | `#21BDE3` |
| Fond de page, fond des champs | `#F2F2F2` |
| Cartes | `#FFFFFF` |
| Boutons de réceptivité inactifs | `#D8D8D8` |
| Bandeau d'alerte rappel du journal | `#FDF2EE` |

Typographie : titres de blocs en capitales grasses (« INFORMATIONS CLIENT », « JOURNAL DU LEAD »). Police exacte non identifiée.

Index des captures : `docs/screenshots/README.md`.

## État des jalons

- **Jalon 1** (validé) : schémas Zod, Drizzle, storage adapter, presets.
- **Jalon 2** (validé) : moteur headless `src/engine/`, couverture 100 %. Puis refonte SVI/E-MILY (commit 6cb1c99).
- **Jalon 3** (en attente du feu vert de Flo) : écran split-screen joueur. Store Zustand `src/store/game-store.ts` (persist + `emergencyPauseAndSave` pour le bouton « 🚨 Client dans le hall ! »), route `/play/[slug]` (connexion concession → vendeur → PIN 4 chiffres, changement de vendeur, leaderboard inter-concessions), layout 100vh : barre RPG, rue des infomédiaires (28 % vh, `src/components/digital-street/`, Framer Motion, cliquer un piéton n'ouvre pas sa fiche), dock des tentations, clone Upyourleads (72 % vh, `src/components/upyourleads-ui/` : Gestion des leads, Mes tâches, Opportunités, Planning, `LeadDetailView` avec modales et « Parcourir le stock », widget d'appel « Écoute Active Tactique »). Validation : `pnpm typecheck && pnpm test && pnpm build`.
