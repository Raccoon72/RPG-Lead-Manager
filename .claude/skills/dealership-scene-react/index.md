# Scène Concession 2D — React DOM

Design et implémentation d'une scène de concession automobile vue de dessus en React DOM pur.
Pas de canvas, pas de moteur de jeu. Ambiance vivante avec personnages autonomes.

## Principe de la scène

La concession est un espace 2D plat (top-down) découpé en zones fonctionnelles.
Les leads entrent comme des clients physiques, progressent vers les vendeurs, et disparaissent
si ignorés. La vue remplace l'interface CRM — le joueur interagit avec des personnages, pas des listes.

## Zones de la scène

```
┌─────────────────────────────────────────────────────────────────┐
│  🌐 Portails Numériques      │  SHOWROOM      │  🏢 Bureaux     │
│  (Flux leads entrants)       │  (Zone attente)│  (Vendeurs)     │
│                              │                │                 │
│  [LBC] [LC] [Site] [E-MILY]  │  🧍🧍🧍        │  🧑‍💼  🧑‍💼       │
│                              │                │                 │
│  → → → → → → → → → → → → →  │                │                 │
└──────────────────────────────│────────────────│─── SORTIE ──────┘
                               │  COULOIR       │  🚪 Concurrence
                               │  (Transit)     │
```

## Implémentation des zones

```tsx
const ZONES = {
  PORTALS:   { x: 0,   y: 0,   w: "18%", h: "100%", bg: "#EEF2FF", label: "Flux entrants" },
  CORRIDOR:  { x: 18,  y: 0,   w: "12%", h: "100%", bg: "#F4F5F7", label: "" },
  SHOWROOM:  { x: 30,  y: 0,   w: "42%", h: "100%", bg: "#FFFBF0", label: "Showroom" },
  OFFICES:   { x: 72,  y: 0,   w: "18%", h: "100%", bg: "#F0FDF4", label: "Bureaux" },
  EXIT:      { x: 90,  y: 0,   w: "10%", h: "100%", bg: "#FEF2F2", label: "→ Concurrence" },
};
```

## Chemins des clients (waypoints en % du conteneur)

```ts
export const LEAD_PATHS = {
  // Client normal : entre, attend dans le showroom, va au bureau
  HANDLED: [
    { x: "5%",  y: "50%" },   // Sort du portail
    { x: "25%", y: "50%" },   // Traverse le couloir
    { x: "55%", y: "40%" },   // Attend dans le showroom
    { x: "75%", y: "30%" },   // Pris en charge au bureau
  ],
  // Client ignoré : attend, s'impatiente, part
  EVAPORATED: [
    { x: "55%", y: "40%" },   // Attend dans le showroom
    { x: "70%", y: "50%" },   // Se dirige vers la sortie
    { x: "95%", y: "50%" },   // Disparaît (porte Concurrence)
  ],
  // Client SVI : reste dans le couloir, coordonnées masquées
  SVI_PENDING: [
    { x: "20%", y: "30%" },
    { x: "20%", y: "70%" },   // Fait les cent pas dans le couloir
    { x: "20%", y: "30%" },
  ],
};
```

## Personnages de la scène

| Type | Couleur | Comportement |
|------|---------|-------------|
| Client normal | `#132238` | Entre, attend, pris en charge ou part |
| Client urgent [S] | `#E94E77` | Marche vite, badge pulsant |
| Client SVI | `#9B7EDE` | Restera dans le couloir jusqu'au débloquage |
| Vendeur actif | `#1496B7` | Se déplace entre showroom et bureau |
| Vendeur inactif | `#9CA3AF` | Fait les cent pas dans les bureaux |
| Secrétaire/Réceptionniste | `#58C496` | Zone d'accueil, mouvement lent |

## Portails visuels (sources de leads)

```tsx
function LeadPortal({ infomediaire, incomingCount }: PortalProps) {
  return (
    <div style={{ position: "relative", padding: 8, borderRadius: 8, background: "white",
                  border: "2px solid #E5E7EB", textAlign: "center", cursor: "default" }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: "#132238" }}>{infomediaire.label}</div>
      {infomediaire.svi && (
        <span style={{ fontSize: 8, background: "#9B7EDE", color: "white",
                       borderRadius: 4, padding: "1px 4px" }}>SVI</span>
      )}
      {incomingCount > 0 && (
        <motion.div
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ repeat: Infinity, duration: 1 }}
          style={{ position: "absolute", top: -6, right: -6, background: "#E94E77",
                   color: "white", borderRadius: "50%", width: 16, height: 16,
                   fontSize: 9, display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          {incomingCount}
        </motion.div>
      )}
    </div>
  );
}
```

## Fiche contextuelle au clic (remplace l'interface CRM)

```tsx
// Slide-up panel — 3 actions max visibles, le reste derrière "Plus"
function LeadPanel({ lead, onClose }: LeadPanelProps) {
  return (
    <motion.div
      initial={{ y: "100%" }}
      animate={{ y: 0 }}
      exit={{ y: "100%" }}
      style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "45%",
               background: "white", borderRadius: "16px 16px 0 0", padding: 16,
               boxShadow: "0 -4px 24px rgba(0,0,0,0.12)", zIndex: 100 }}
    >
      <LeadHeader lead={lead} />
      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <ActionButton color="#9B7EDE" label="Rappel" icon="📞" onClick={() => scheduleCallback(lead)} />
        <ActionButton color="#5D9CEC" label="RDV" icon="📅" onClick={() => scheduleAppointment(lead)} />
        <ActionButton color="#132238" label="Action" icon="⚡" onClick={() => openActions(lead)} />
      </div>
    </motion.div>
  );
}
```

## Ambiance autonome (hors leads actifs)

```tsx
// 2-3 vendeurs et 1 secrétaire qui bougent indépendamment du gameplay
// Seed déterministe = même comportement à chaque render, pas d'effet flicker
function AmbientStaff({ seed }: { seed: number }) {
  const paths = useMemo(() => generateStaffPaths(seed), [seed]);
  return (
    <>
      {paths.map((p, i) => (
        <AmbientCharacter key={i} waypoints={p} delay={i * 1.3} color={STAFF_COLORS[i % 3]} />
      ))}
    </>
  );
}
```

## Checklist scène

- [ ] Les zones sont visuellement distinctes (couleurs douces, labels discrets)
- [ ] Les portails montrent leur type et leur compteur de leads en attente
- [ ] Les clients entrant sont visibles dès leur apparition
- [ ] La porte "Concurrence" est clairement identifiée (rouge, icône départ)
- [ ] 3+ personnages de fond bougent en permanence
- [ ] Le clic sur un client ouvre la fiche en < 100ms (AnimatePresence)
- [ ] Le badge [S] pulse sur les clients en souffrance
- [ ] Les clients SVI restent dans le couloir avec une icône distincte

## Version notes

Créé le 2026-12-12 pour Upyourleads RPG. Adapté marque blanche distribution automobile.
