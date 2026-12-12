---
name: model-optimizer
description: >
  Stratégie d'optimisation de modèle en cours de session. Dicte quel modèle
  utiliser pour chaque type de tâche afin de minimiser la consommation de tokens
  tout en maximisant la qualité. Déclencher avec /model-optimizer ou
  "optimise le modèle", "quel modèle utiliser", "change de modèle".
metadata:
  type: feedback
---

# Stratégie d'optimisation de modèle

## Règle générale
Le modèle actif ne peut pas changer en cours de conversation principale.
En revanche, chaque sous-agent (Agent tool) peut être lancé avec un modèle différent
via le paramètre `model`. Exploiter ceci systématiquement.

## Matrice de décision

| Tâche | Modèle recommandé | Raison |
|---|---|---|
| Lecture/recherche de fichiers | `haiku` | Lecture pure, pas de raisonnement complexe |
| Grep, ls, find, git log | `haiku` | Opérations shell simples |
| Génération de composants UI isolés | `haiku` | Templates répétitifs |
| Écriture de tests unitaires simples | `haiku` | Patterns prévisibles |
| Architecture, refactoring cross-fichiers | `sonnet` | Raisonnement multi-fichiers |
| Débogage typecheck / erreurs complexes | `sonnet` | Analyse causale |
| Implémentation d'une feature complète | `sonnet` | Équilibre qualité/coût |
| Conception d'API / schémas de données | `sonnet` | Précision métier requise |
| Revue de PR, analyse de sécurité | `opus` | Jugement nuancé |
| Planification architecture long terme | `opus` | Pensée stratégique |

## Application pratique dans le projet RPG

```
# Lire les schemas pour informer une implémentation → haiku
Agent({ subagent_type: "general-purpose", model: "haiku", prompt: "Lis src/schemas/ et résume les types exportés en < 200 mots" })

# Implémenter un composant React → sonnet (défaut)
Agent({ subagent_type: "coder", model: "sonnet", prompt: "Implémente ReportingView.tsx selon la spec..." })

# Décider l'architecture du Studio CSM → opus
Agent({ subagent_type: "architecture", model: "opus", prompt: "Conçois l'architecture du /studio en tenant compte de..." })
```

## Économies estimées (projet RPG)
- Remplacer les lectures de fichiers par des agents haiku : ~60% moins cher sur ces tâches
- Réserver opus aux décisions d'architecture (< 5% du temps) : économie globale ~20%
- Total estimé sur jalons 4-6 : économie de 30-40% vs tout en sonnet

## Règle d'or
> Si la tâche ne demande pas de jugement, utilise haiku.
> Si la tâche demande de la créativité ou de l'analyse, utilise sonnet.
> Si la tâche demande de la sagesse architecturale, utilise opus.
