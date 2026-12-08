# Arklandia

A 10,000-year living-world history simulator. Volcano-bound dragons, five sapient peoples, named families
whose traits drive their choices, rare elemental magic, and knowledge that is found, lost and found again.
You are the world's god: watch, inspect, intervene, or let the peoples invent false gods of their own.

The full design lives in [`GAME_DESIGN.md`](GAME_DESIGN.md).

## Status
- **M1 World** ✅ Seeded 6-continent hex world, climate, biomes, rivers, resources, volcanic ridges with
  Burning Flight cycles, and a clean, smooth map with 6 map modes and an inspector.
- **Next: M2 Wreck**: the founders, population, Houses and characters, records and tech loss.

## Download and play
Arklandia is a desktop game for **Windows, macOS and Linux**. Get the installer for your computer from the
[Releases page](../../releases/latest):

| Computer | File | Then |
|---|---|---|
| Windows | `Arklandia_…_x64-setup.exe` | Run it. Leave **Create desktop shortcut** ticked on the last page. |
| macOS | `Arklandia_…_universal.dmg` | Open it and drag Arklandia into Applications (and onto your Dock). |
| Linux | `Arklandia_…_amd64.AppImage` (or `.deb` / `.rpm`) | Make the AppImage executable and run it. The first run puts an icon on your desktop and in the app menu. |

The installers are not code-signed yet: on Windows click *More info → Run anyway*; on macOS right-click the app
and choose *Open* the first time.

**Music:** the ♫ button in the bottom bar (or **M**) opens the Songbook: 500 original fantasy songs, from tavern
jigs and sea shanties to elven airs, dwarven forge hymns and dragon epics, shuffled for you. **N** skips a song.

**Making a release:** push a version tag (for example `git tag v1.3.0 && git push origin v1.3.0`), or run the
*Desktop app* workflow from the Actions tab. It builds every installer and attaches them to a GitHub Release.

## Run it from source
```bash
npm install
npm run dev
```
Open the printed URL. Add `#seed=123` to the address to load a specific world.

Other commands:
```bash
npm run build                 # type-check and production build
npm run worldstats -- 1 40    # headless check of 40 worlds against the design targets
npm run desktop               # build the desktop app and installers for this computer (needs Rust)
npm run songbook              # rebuild the Songbook's 500 song recipes
```

## Tech
TypeScript, PixiJS v8 (WebGL) and Vite; the desktop app is Tauri 2. The simulation in `src/sim/` is pure and deterministic, so the same
seed always gives the same world.
