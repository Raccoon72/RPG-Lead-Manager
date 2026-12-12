---
name: game-experience
description: >
  Optimise l'expérience de jeu d'un serious game RPG B2B pour qu'elle soit à la fois
  ludique et formatrice. Couvre : boucles de feedback, progression pédagogique, rétention
  de l'apprenant, dynamique de tension/récompense et cohérence entre simulation et apprentissage.
  Déclencher avec /game-experience ou "optimise l'expérience", "rends le jeu plus ludique",
  "améliore la formation".
metadata:
  type: feedback
---

# Game Experience — Serious Game RPG B2B

## Principe fondamental

Un serious game efficace crée une **boucle d'apprentissage active** :
> Comprendre → Essayer → Échouer proprement → Réfléchir → Réessayer mieux

La simulation est l'outil, pas la fin. Chaque décision de game design doit répondre à :
*« Qu'est-ce que l'apprenant comprend mieux après cette interaction ? »*

---

## 1. Boucles de feedback (ce que le joueur ressent)

### Court terme (< 5 secondes)
- Chaque action doit produire une **réponse immédiate visible** : animation, couleur, son, chiffre.
- Les actions bonnes = vert, succès, progression. Mauvaises = rouge doux, non-bloquant.
- **Interdit** : feedback différé de plus de 300ms sans indicateur de chargement.

### Moyen terme (1–10 minutes de simulation)
- La **jauge Sang-Froid** (`composure`) doit fluctuer visiblement selon les actions.
- Le **compteur de commission** doit progresser à chaque micro-succès, pas seulement à la clôture.
- Les leads en souffrance doivent « pousser » visuellement (badge [S] animé, timers urgents).

### Long terme (session complète)
- Score, commission et badges doivent raconter une **histoire de progression**.
- Le débrief final (widget appel + résultat) doit formuler explicitement le comportement appris.

---

## 2. Conception pédagogique (ce que l'apprenant apprend)

### Principe de charge cognitive
- Introduire **1 concept à la fois**. Jalon 1 = prise en charge rapide. Jalon 2 = SVI. Jalon 3 = planning.
- Les premières minutes : peu de leads, délais généreux, feedback positif abondant.
- Augmenter progressivement : densité de leads, urgences SVI, gestion du planning.

### Erreur productive
- Laisser l'apprenant échouer sur un lead (évaporation) au moins une fois.
- Afficher le **coût de l'inaction** : « Ce lead est parti chez la concurrence. Commission perdue : 1 200 € ».
- Ne jamais bloquer le jeu sur une erreur : `l'échec continue d'avancer`.

### Ancrage contextuel
- Les noms de leads, infomédiaires et véhicules doivent être **réalistes et reconnaissables**.
- Le vocabulaire UX doit correspondre exactement à Upyourleads réel (aucun term inventé).
- Les situations doivent refléter des cas vécus (ex : LBC avec coordonnées masquées).

---

## 3. Tension et récompense (dynamique RPG)

### Sources de tension
1. **Timer d'évaporation** : rouge < 30 min, ambre 30–60 min, vert > 1h.
2. **Souffrance [S]** : badge animé + notification sonore (si disponible).
3. **Sang-Froid** : diminue sous pression, restauré par les pauses maîtrisées.
4. **Client dans le hall** : pause forcée — coût d'interruption visible.

### Sources de récompense
1. **Commission immédiate** : +X € à chaque micro-action positive.
2. **Badge [RDV pris]** : confirmation visuelle + son court.
3. **Pause Maîtrisée** : bonus si 0 lead en péril → sentiment de contrôle.
4. **Coupe Inter-Concessions** : classement comparatif stimulant.

### Anti-patterns à éviter
- ❌ Récompenses trop fréquentes → perd sa valeur
- ❌ Pénalités bloquantes → frustration sans apprentissage
- ❌ Timer toujours visible mais jamais urgent → habituation

---

## 4. Accessibilité pédagogique

### Onboarding progressif
- Jalon Onboarding Junior : tutoriel inline (coach bulle) sur les 3 premières actions.
- Flèches contextuelles vers le prochain lead le plus urgent.
- Explication de chaque nouvelle mécanique au moment de sa première apparition.

### Réduction de charge cognitive
- Maximum 7 leads visibles sans filtre (réduire par filtre actif).
- Tri par défaut = urgence (leads proche évaporation en haut).
- Libellés d'action courts et sans jargon pour les juniors.

### Mode Débrief
- En fin de session : replay des 3 erreurs les plus coûteuses avec explication.
- Axes de coaching générés par `coachingAxes()` affichés avec un titre humain.
- Score pédagogique affiché ≠ score RPG (deux métriques distinctes).

---

## 5. Cohérence simulation ↔ apprentissage

### Règle d'or
> Chaque mécanisme de jeu doit avoir un **équivalent direct dans la réalité métier**.

| Mécanisme jeu | Réalité métier |
|---|---|
| Évaporation | Lead parti chez un concurrent sans réponse |
| Souffrance [S] | SLA dépassé, plainte client, pénalité contrat |
| Rang SVI | Leads LBC/LC à coordonnées masquées en vrai |
| Sang-Froid | Capacité à gérer la pression showroom |
| Vortex Temporel | Coût d'opportunité d'une distraction |
| Commission | Motivation intrinsèque du vendeur |

### Fidelité de la simulation
- Les délais de souffrance doivent correspondre aux SLA réels du client.
- Les noms d'infomédiaires doivent être les vrais (LBC, La Centrale, etc.).
- Les scripts de dialogue doivent refléter les vraies situations terrain.

---

## 6. Checklist d'audit d'expérience

Exécuter avant chaque livraison de jalon :

- [ ] Chaque action clé produit un feedback visible en < 300ms
- [ ] Le joueur comprend pourquoi il a perdu un lead (message explicite)
- [ ] Le score/commission varie à chaque minute de jeu (pas plat)
- [ ] La charge cognitive est gérable : pas plus de 3 urgences simultanées au démarrage
- [ ] Le vocabulaire correspond exactement à Upyourleads réel
- [ ] Le mode Encadrant apprend quelque chose de différent du mode Vendeur
- [ ] Le débrief final est formatif, pas punitif

---

## Application dans le projet Upyourleads RPG

### Jalons concernés
- **Jalon 3** : feedback widget appel (posture = débrief immédiat ✓), Vortex Temporel (coût visible ✓)
- **Jalon 4** : Reporting Encadrant doit montrer la *causalité* (souffrance → manque de closing)
- **Jalon 5** : 3 missions scénarisées = progression pédagogique explicite avec briefing/débriefing
- **Jalon 6** : `/report/[slug]` = outil de coaching direction, pas seulement de stats

### Axes d'amélioration identifiés
1. **Feedback de commission absent** : chaque RDV pris devrait afficher `+X €` animé
2. **Transition évaporation silencieuse** : manque notification visuelle percutante
3. **Score plat** : le score ne varie pas assez pendant la session
4. **Tutoriel manquant** : mode Junior n'a pas de coach inline
