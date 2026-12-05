# Arklandia

A 10,000-year living-world history simulator. Volcano-bound dragons, five sapient peoples, named families
whose traits drive their choices, rare elemental magic, and knowledge that is found, lost and found again.
You are the world's god: watch, inspect, intervene, or let the peoples invent false gods of their own.

The full design lives in [`GAME_DESIGN.md`](GAME_DESIGN.md).

## Status
- **M1 World** ✅ Seeded 6-continent hex world, climate, biomes, rivers, resources, volcanic ridges with
  Burning Flight cycles, and a clean, smooth map with 6 map modes and an inspector.
- **Next: M2 Wreck**: the founders, population, Houses and characters, records and tech loss.

## Run it
```bash
npm install
npm run dev
```
Open the printed URL. Add `#seed=123` to the address to load a specific world.

Other commands:
```bash
npm run build                 # type-check and production build
npm run worldstats -- 1 40    # headless check of 40 worlds against the design targets
```

## Tech
TypeScript, PixiJS v8 (WebGL) and Vite. The simulation in `src/sim/` is pure and deterministic, so the same
seed always gives the same world.
