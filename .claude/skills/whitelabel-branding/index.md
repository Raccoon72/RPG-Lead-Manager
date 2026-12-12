# Marque Blanche — Serious Game Distribution Automobile

Règles pour construire un serious game revendable à n'importe quel groupe de distribution
automobile, sans aucune référence à un logiciel tiers, une marque ou un fournisseur spécifique.

## Principe fondamental

> Le jeu forme aux **comportements métier**, pas à l'usage d'un logiciel.
> Le CRM interne du groupe est simulé sous une marque neutre.

## Ce qu'il faut supprimer ou neutraliser

| À supprimer | Remplacer par |
|-------------|---------------|
| "Upyourleads" (nom, logo) | "LeadFlow" ou variable `config.crmName` |
| Logo Upyourleads | Logo du groupe client (variable `config.logo`) |
| Références API/intégration Upyourleads | Références génériques "votre CRM" |
| Couleurs hardcodées Upyourleads | Design tokens injectés depuis `TenantConfig` |
| Noms d'infomédiaires réels (LBC, La Centrale) | Configurables dans `TenantConfig.infomediaires` |
| `upyourleads.fr` dans les textes | `config.crmUrl` ou suppression |
| "CSM" (Customer Success Manager) | "Formateur" ou `config.adminTitle` |

## Configuration de la marque blanche

```ts
// Tout ce qui peut changer selon le client est dans TenantBranding
interface TenantBranding {
  crmName: string;          // Ex: "AutoFlow", "LeadPilot", "CRM Pro"
  groupName: string;        // Ex: "Groupe Dupont Automobiles"
  logoUrl: string;          // URL du logo client
  primaryColor: string;     // Couleur principale (ex: "#132238" ou couleur du groupe)
  accentColor: string;      // Couleur d'accentuation
  adminTitle: string;       // Ex: "Formateur", "Responsable Formation", "CSM"
  reportTitle: string;      // Ex: "Rapport de Formation", "Bilan Direction"
}
```

## Tokens CSS dynamiques (injectés depuis la config)

```tsx
// À la racine de l'app, injecter les tokens depuis la config du tenant
function BrandProvider({ branding, children }: { branding: TenantBranding; children: React.ReactNode }) {
  return (
    <div style={{
      "--color-primary": branding.primaryColor,
      "--color-accent": branding.accentColor,
      "--crm-name": `"${branding.crmName}"`,
    } as React.CSSProperties}>
      {children}
    </div>
  );
}
```

## Textes à paramétrer

```ts
// Tous les textes qui font référence à un logiciel ou une marque
const UI_STRINGS = {
  appTitle: (config: TenantBranding) => `Formation ${config.groupName}`,
  crmLabel: (config: TenantBranding) => config.crmName,
  loginTitle: "Accédez à votre session de formation",
  reportTitle: (config: TenantBranding) => config.reportTitle,
  adminArea: (config: TenantBranding) => `Espace ${config.adminTitle}`,
};
```

## Ce qui reste générique (ne change pas)

- Mécaniques de jeu (évaporation, souffrance, scoring)
- Architecture Next.js/React
- Design system de base (layout, typographie)
- Logique moteur (`src/engine/`)
- Schémas Zod (noms de champs techniques)

## Ce qui est configurable par groupe

- Nom et logo du CRM simulé
- Couleurs primaires
- Noms des infomédiaires et types de leads
- Noms des concessions et équipes (via preset)
- Textes des briefings et débriefings de mission
- Passcodes CSM et Direction

## Routes à renommer pour la marque blanche

| Route actuelle | Route neutre |
|---------------|--------------|
| `/studio` | `/admin` ou `/formateur` |
| `/admin/insights` | `/admin/tableau-de-bord` |
| Textes "CSM" dans l'UI | Variable `config.adminTitle` |

## Checklist marque blanche

- [ ] Aucune occurrence de "Upyourleads" dans l'UI visible (hors engine/schemas internes)
- [ ] Le `crmName` est affiché partout où apparaissait "Upyourleads"
- [ ] Le logo est chargé depuis `config.logoUrl` (fallback : initiales du groupe)
- [ ] Les couleurs primaires viennent de `TenantBranding`, pas hardcodées
- [ ] Les noms d'infomédiaires sont dans `TenantConfig`, pas dans le code
- [ ] Les textes "formateur/CSM" utilisent `config.adminTitle`
- [ ] Le rapport direction utilise `config.reportTitle`
- [ ] Aucune URL externe visible dans l'interface

## Version notes

Créé le 2026-12-12. Priorité : marque blanche revendable à tout groupe de distribution automobile.
