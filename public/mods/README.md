# Arklandia mods

A mod is one JSON file that adds to or changes the game's content. To use a mod:

1. Put its `.json` file in this folder.
2. Add its file name to `index.json`, e.g. `{ "mods": ["my-mod.json"] }`.
3. Reload the game. Mods can be switched on and off in ⚙ Settings → 🧩 Mods, which also shows any problems found.

You can also import a mod file from that panel without touching this folder.

## Format

```json
{
  "id": "my-mod",
  "name": "My mod",
  "version": "1.0",
  "order": 100,
  "data": {
    "techs.json":   { "techs":   [ { "id": "STEAM_ENGINE", "cost": 300000 } ] },
    "dragons.json": { "species": [ { "id": "MAGMA_WYRM", "lifespan": 1500 } ] }
  }
}
```

- `data` maps content file names (the files in the game's `src/data` folder: `species.json`, `techs.json`,
  `dragons.json`, `powers.json`, `modes.json`, `works.json`, `magic.json`, `mounts.json`, `achievements.json`, …)
  to the changes to make.
- Lists of things with an `id` are merged entry by entry: an existing id is changed field by field; a new id is
  added and must have every field the existing entries all have; `{ "id": "X", "$remove": true }` removes one.
- Any other value replaces what is there, if it is the same kind of value.
- Mods load in `order`, lowest first. A later mod can change what an earlier one added.
- Saves remember which mods a world was made with, and warn when you load it with different ones.

Removing things other content depends on (a species a start mode uses, a tech another tech needs) can break a world.
