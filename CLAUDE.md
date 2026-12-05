# Arklandia — project rules

## RULE 1 (mandatory): read the design doc before working
Before starting **any** work on a prompt, read `GAME_DESIGN.md` (at least §0 Priority rules, §19 Decisions
log, §20 Approved fixes, and every section relevant to the task). Briefly state which sections you consulted.
The design doc is the source of truth. If a request conflicts with it, point that out, and update the doc when
the user decides.

## Other rules
- When the user approves a design change, update `GAME_DESIGN.md` (and its Decisions log) in the same turn.
- Priority: the user's explicit edits > the video's rules and quirks (§1) > my own liberties.
- Stack: TypeScript + PixiJS v8 (WebGL) + Vite. The sim core (`src/sim/`) must stay pure and deterministic
  (seeded PRNG, no DOM, no Math.random), so it runs in a Web Worker and headless in Node.
- All content (races, dragons, techs, modes…) should be data-driven, ready for mod support (§30).

## Layout
- `GAME_DESIGN.md`: design doc
- `src/sim/`: deterministic simulation and world generation (no DOM)
- `src/render/`: PixiJS rendering
- `src/ui/`: DOM UI panels
- `scripts/`: headless tools (world stats, batch runner)

## Commands
- `npm run dev`: dev server
- `npm run build`: type-check + production build
- `npm run worldstats -- <seed>`: headless world-gen report
