# Upyourleads RPG Training Simulator

Jalons 1 et 2 : contrats de données, presets, moteur headless `src/engine/`. Voir `CLAUDE.md`.

```
pnpm install
pnpm typecheck && pnpm test && pnpm build
```

- `src/schemas/` : contrats Zod (tenant, lead, dialogues, presets, télémétrie)
- `src/db/schema.ts` + `drizzle/` : 5 tables PostgreSQL
- `src/lib/storage-adapter.ts` : PostgreSQL si `DATABASE_URL` joignable, sinon localStorage, sinon mémoire
- `src/presets/` : 8 archétypes de dialogue, preset Plaque PACA (detox), preset Onboarding Junior
- `docs/screenshots/` : captures de référence
