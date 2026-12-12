# 2D Characters — React DOM + Framer Motion (No Canvas)

Crée des personnages 2D animés dans React DOM pur avec Framer Motion. Zéro canvas, zéro Phaser.
Adapté aux serious games B2B qui doivent rester testables et accessibles.

## Quand utiliser

- Créer des personnages qui se déplacent en autonomie dans une scène (vendeurs, clients, etc.)
- Animer des cycles de marche, d'attente, de réaction
- Représenter visuellement des entités métier (leads = clients physiques)
- Ajouter du game feel sans quitter l'écosystème React

## Architecture de base

### Structure d'un personnage SVG inline

```tsx
// Personnage minimaliste mais expressif — corps géométrique animable segment par segment
function Character({ color = "#132238", label, mood = "idle" }: CharacterProps) {
  const bounce = mood === "walking"
    ? { y: [0, -4, 0, -2, 0] }
    : { y: [0, -1, 0] };

  return (
    <motion.div
      animate={bounce}
      transition={{ repeat: Infinity, duration: mood === "walking" ? 0.5 : 2, ease: "easeInOut" }}
      style={{ position: "absolute", display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      {/* Tête */}
      <motion.div
        style={{ width: 20, height: 20, borderRadius: "50%", background: color, marginBottom: 2 }}
      />
      {/* Corps */}
      <motion.div style={{ width: 14, height: 22, background: color, borderRadius: 4 }} />
      {/* Label optionnel */}
      {label && (
        <div style={{ fontSize: 9, color: "#666", marginTop: 2, whiteSpace: "nowrap" }}>{label}</div>
      )}
    </motion.div>
  );
}
```

### Déplacement autonome vers un waypoint

```tsx
// Chaque personnage a une position actuelle et une cible. useEffect déclenche l'animation.
function MovingCharacter({ waypoints, durationPerStep = 2 }: MovingProps) {
  const controls = useAnimationControls();
  const [step, setStep] = useState(0);

  useEffect(() => {
    const target = waypoints[step];
    if (!target) return;
    controls.start({ x: target.x, y: target.y, transition: { duration: durationPerStep, ease: "linear" } })
      .then(() => setStep((s) => (s + 1) % waypoints.length));
  }, [step, waypoints, controls, durationPerStep]);

  return (
    <motion.div animate={controls} style={{ position: "absolute" }}>
      <Character mood="walking" />
    </motion.div>
  );
}
```

### Urgence visible sans UI (lead qui s'évapore)

```tsx
// La vitesse + la couleur communiquent l'urgence — pas besoin de timer affiché
function LeadCharacter({ urgency }: { urgency: number }) { // 0=ok, 1=danger
  const color = urgency > 0.7 ? "#E94E77" : urgency > 0.4 ? "#F59E0B" : "#132238";
  const speed = 0.5 + urgency * 1.5; // marche de plus en plus vite

  return (
    <MovingCharacter
      waypoints={EVAPORATION_PATH}
      durationPerStep={3 / speed}
      color={color}
    />
  );
}
```

## Patterns

### 1. Scène à zones (top-down CSS)

```tsx
// La scène est un div relatif. Les personnages sont absolus dessus.
// Pas d'isométrique complexe — vue de dessus plate, zones colorées.
<div style={{ position: "relative", width: "100%", height: "60vh", background: "#F4F5F7", overflow: "hidden" }}>
  <Zone label="Entrée" x={0} y={40} w={12} h={20} color="#E8F5E9" />
  <Zone label="Showroom" x={12} y={0} w={60} h={100} color="#FFF9F0" />
  <Zone label="Bureaux" x={72} y={0} w={28} h={100} color="#EEF2FF" />
  {leads.map((lead) => <LeadCharacter key={lead.id} lead={lead} />)}
  {vendors.map((v) => <VendorCharacter key={v.id} vendor={v} />)}
</div>
```

### 2. Waypoints prédéfinis par zone

```ts
// Pas de pathfinding — des chemins scriptés suffisent pour un serious game B2B
export const CLIENT_PATHS = {
  NORMAL: [
    { x: 20, y: 50 },   // Entre dans la concession
    { x: 150, y: 50 },  // Marche dans le couloir
    { x: 280, y: 80 },  // Attend devant un bureau
  ],
  EVAPORATION: [
    { x: 150, y: 50 },
    { x: 500, y: 50 },  // Sort vers la porte "Concurrence"
  ],
};
```

### 3. Réaction au clic — fiche contextuelle

```tsx
// Cliquer sur un personnage ouvre une fiche, pas toute l'interface CRM
function LeadCharacter({ lead, onClick }: { lead: Lead; onClick: () => void }) {
  return (
    <motion.div
      whileHover={{ scale: 1.15 }}
      whileTap={{ scale: 0.9 }}
      onClick={onClick}
      style={{ cursor: "pointer", position: "absolute", x: lead.x, y: lead.y }}
    >
      <Character mood={lead.waiting ? "idle" : "walking"} color={urgencyColor(lead)} />
      {lead.suffering && (
        <motion.div
          animate={{ scale: [1, 1.3, 1] }}
          transition={{ repeat: Infinity, duration: 0.8 }}
          style={{ position: "absolute", top: -8, right: -8, background: "#E94E77",
                   color: "white", borderRadius: "50%", width: 14, height: 14,
                   fontSize: 8, display: "flex", alignItems: "center", justifyContent: "center" }}
        >S</motion.div>
      )}
    </motion.div>
  );
}
```

### 4. Ambiance — personnages autonomes en arrière-plan

```tsx
// Vendeurs et secrétaires qui bougent sans interaction — donnent vie à la scène
function AmbientVendor({ id }: { id: number }) {
  const idleWaypoints = useMemo(() => generateIdlePath(id), [id]); // déterministe par seed
  return <MovingCharacter waypoints={idleWaypoints} durationPerStep={4 + id} />;
}
```

## Checklist avant livraison

- [ ] Chaque personnage a un cycle d'animation visible (bounce ou marche)
- [ ] L'urgence est lisible visuellement sans lire un chiffre
- [ ] Cliquer sur un personnage déclenche une réaction immédiate (< 100ms)
- [ ] La scène reste fluide avec 10+ personnages simultanés
- [ ] Les personnages ne sortent pas des limites de la scène
- [ ] Le badge [S] est animé et visible à distance

## Gotchas

- **Ne jamais animer en `_process` ou `useEffect` polling** : utiliser `animate().then()` pour enchaîner les waypoints
- **Framer Motion `useAnimationControls` ≠ `animate` prop** : les deux ne se combinent pas sur le même composant
- **Position absolue dans un parent relatif** : toujours `overflow: "hidden"` sur le parent
- **10+ personnages = re-renders coûteux** : `React.memo` sur chaque composant personnage, state dans le parent uniquement

## Stack

- Framer Motion 11+ (`useAnimationControls`, `motion.div`, `AnimatePresence`)
- React 19 (pas de `useEffect` pour les animations continues — préférer `useAnimationControls`)
- Tailwind CSS pour les zones de fond, inline styles pour les positions dynamiques

## Version notes

Créé le 2026-12-12 pour Upyourleads RPG. Stack : Next.js 15, React 19, Framer Motion, Tailwind v4.
