"""Expand the race tables (part1–4) into src/data/species.json and variants.json (GAME_DESIGN §39).
Run: python3 scripts/races/build.py  — idempotent: replaces earlier pool entries."""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import part1, part2, part3, part4  # noqa: F401  (each appends to part1.R)
R = part1.R
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
DATA = os.path.join(ROOT, "src", "data")

BIOMES = ["OCEAN", "COAST", "PLAINS", "FOREST", "DEEP_FOREST", "HILLS", "HIGH_MOUNTAINS", "VOLCANIC_CALDERA", "TUNDRA", "DESERT", "SWAMP"]
TRAITS = ["courage", "cunning", "animal", "curiosity", "ambition", "leadership", "piety", "empathy"]
LIFE = {  # r, lifespan, maturity, fertileUntil, generation, traitSpread, tribe, plagueResist, density
    "brief": (.032, [25, 40], 8, 28, 11, .17, [60, 110], .15, .45),
    "short": (.027, [40, 60], 12, 40, 16, .16, [50, 95], .25, .6),
    "mortal": (.021, [55, 85], 16, 45, 24, .15, [45, 85], .25, 1.0),
    "long1": (.013, [110, 200], 24, 100, 40, .14, [40, 80], .45, 1.1),
    "elder": (.009, [220, 400], 40, 200, 75, .13, [35, 70], .6, 1.3),
    "ageless": (.006, [450, 850], 70, 400, 125, .12, [30, 60], .8, 1.5),
}
POLITY = {  # factionForms, tribeForms, govNames, diffusion, fracture, medium
    "moot": (["{c} Moot", "Free Holdings of {c}", "Hundreds of {c}"], ["{c} Hearths", "Folk of {c}"], {"Kingdom": "Moot", "Empire": "Great Moot"}, 1.2, .8, None),
    "guild": (["{c} Compact", "Guild-Realm of {c}", "{c} Syndicate"], ["{c} Workshop", "{c} Burrow"], {"Kingdom": "Compact"}, 1.3, .9, ("craft", "MASONRY", "RUNE")),
    "herd": (["{c} Herds", "Great Plain of {c}", "{c} Stampede"], ["{c} Herd", "{c} Run"], {"Kingdom": "Great Herd"}, 1.1, 1.1, None),
    "titan": (["Jarldom of {c}", "{c} Steading", "Realm of {c}"], ["{c} Steading", "{c} Hall"], {"Kingdom": "Jarldom", "Empire": "High Jarldom"}, .8, 1.1, ("craft", "MASONRY", "RUNE")),
    "grove": (["{c} Grove", "Wildwood of {c}", "Green Council of {c}"], ["{c} Ring", "{c} Thicket"], {"Kingdom": "Green Council"}, .8, .8, None),
    "pod": (["Tide-Court of {c}", "{c} Shoal", "Reef of {c}"], ["{c} Pod", "{c} School"], {"Kingdom": "Tide-Court"}, 1.1, .9, None),
    "temple": (["Theocracy of {c}", "{c} Sanctum", "Holy Realm of {c}"], ["{c} Shrine", "Faithful of {c}"], {"Kingdom": "Theocracy", "Empire": "Holy Empire"}, 1.0, .8, ("craft", "WRITING", "SCROLL")),
    "tribe": (["{c} Confederacy", "Tribes of {c}", "{c} Nation"], ["{c} Band", "{c} Tribe"], {}, 1.0, 1.1, ("oral", "TALLY")),
    "warren": (["{c} Warrens", "Swarm of {c}"], ["{c} Warren", "{c} Burrows"], {"Kingdom": "Warlordship", "Empire": "Swarm-Empire"}, 1.1, 2.0, None),
    "pack": (["{c} Pack-Lands", "Packs of {c}", "{c} Howl"], ["{c} Pack", "{c} Den"], {"Kingdom": "Great Pack"}, 1.0, 1.4, ("oral", "TALLY")),
    "caravan": (["Sultanate of {c}", "{c} Caravanserai", "{c} Emirate"], ["{c} Caravan", "{c} Tents"], {"Kingdom": "Sultanate", "Empire": "High Sultanate"}, 1.4, 1.0, None),
    "spirit": (["{c} Mandate", "Shrine-Realm of {c}", "Veil of {c}"], ["{c} Shrine", "{c} Hollow"], {"Kingdom": "Mandate", "Empire": "Heavenly Mandate"}, 1.0, .9, None),
    "flock": (["Aerie of {c}", "{c} Eyrie", "Wingcourt of {c}"], ["{c} Flock", "{c} Roost"], {"Kingdom": "Eyrie"}, 1.2, 1.1, None),
    "hive": (["{c} Hive", "Brood of {c}", "Hive-Queendom of {c}"], ["{c} Nest", "{c} Mound"], {"Kingdom": "Queendom", "Empire": "Hive-Empire"}, .9, .45, None),
    "coven": (["Coven of {c}", "{c} Conclave", "Dark Compact of {c}"], ["{c} Coven", "{c} Circle"], {"Kingdom": "Conclave"}, 1.0, 1.0, None),
    "forge": (["{c} Forgehold", "Anvil-Realm of {c}", "{c} Foundry"], ["{c} Forge", "{c} Kiln"], {"Kingdom": "Forgehold"}, .9, .8, ("craft", "MASONRY", "RUNE")),
    "court": (["Court of {c}", "{c} Dominion", "Realm of {c}"], ["{c} Kindred", "Circle of {c}"], {}, .9, .8, None),
    "nocturne": (["{c} Nightcourt", "Dark Dominion of {c}", "Night-Realm of {c}"], ["{c} Brood", "{c} Crypt"], {"Kingdom": "Nightcourt"}, .8, .9, None),
    "clan": (["Clans of {c}", "{c} Clanhold", "Throne of {c}"], ["Clan {c}", "{c} Hearths"], {"Kingdom": "High Clanship"}, 1.0, 1.0, None),
    "horde": (["{c} Horde", "Raiders of {c}", "{c} Warhost"], ["{c} Warband", "{c} Crew"], {"Kingdom": "Horde"}, 1.0, 1.4, ("oral", "TALLY")),
}
MODES = {"dorian", "aeolian", "mixolydian", "lydian", "phrygian", "phrygianDominant", "pentatonic", "minorPent"}
CONDS = {"library_forest", "deep_forest", "fire_or_deep", "coast_sailing", "mountain", "hills", "under_volcano", "iron_discipline", "mountain_rare"}
LINES = {"build", "farm", "lightning", "lore", "metal", "powder", "sea", "steam", "trade", "war"}
FEATS = set("""curls bigfeet bignose horsebody bullhorns snout fur smallhorns goatlegs bark leafhair fins scales gills serpentbody hood tail
spots catears whiskers beak feathers wings foxears glow talons frost tusks stone sealskin bigeyes shell mandibles antennae fourarms chitin
stripes manyeyes cap petals cracks flamehair crystals windhair translucent waterhair halo horns fangs wolfears roundears longears claws
tentacles smalleyes batears trunk nosehorn ramhorns antlers deerears mane monkeyface cyclops smoketail jackalears shine snakehair dishhead
mask cowtail blankface veil starspeckle whitebelly quills buckteeth metal spines flower""".split())
TECHS = {t["id"] for t in json.load(open(os.path.join(DATA, "techs.json")))["techs"]}
charge_src = open(os.path.join(ROOT, "src", "render", "heraldry.ts")).read()
CHARGES = set(re.findall(r'"([a-z]+)"', charge_src[charge_src.index("export const CHARGES"):charge_src.index("export const DIVISIONS")]))

def hexn(s): return s.lower()
species, variants, errs = [], [], []
seen = set()
for k in R:
    i = k["id"]
    if i in seen: errs.append(f"duplicate {i}")
    seen.add(i)
    r0, life, mat, fert, gen, spread, tribe, pres, dens = LIFE[k["life"]]
    pol = POLITY[k["polity"]]
    homes = k["homes"].split()
    aff = [0.0] + [0.55] * 10
    aff[BIOMES.index("VOLCANIC_CALDERA")] = 0.15
    if k.get("under"): aff[BIOMES.index("HIGH_MOUNTAINS")] = max(aff[6], .7); aff[BIOMES.index("HILLS")] = max(aff[5], .8)
    for n, b in enumerate(homes):
        aff[BIOMES.index(b)] = [1.35, 1.2, 1.05][min(n, 2)]
    if k.get("sea"): aff[1] = max(aff[1], 1.45)
    aff[1] = max(aff[1], 0.85)  # every people can hold a shore (the Wreck lands on one; Elves/Humans are 1.1)
    tr = [round(min(.95, max(.05, .5 + k["traits"].get(t, 0))), 2) for t in TRAITS]
    on, vo, co, pl, tails = [x.split(",") for x in k["voice"].split("|")]
    for m in k["music"]:
        if m not in MODES: errs.append(f"{i}: music {m}")
    for c in k["charges"]:
        if c not in CHARGES: errs.append(f"{i}: charge {c}")
    for l in k["lines"]:
        if l not in LINES: errs.append(f"{i}: line {l}")
    feats = k["feat"].split()
    for f in feats:
        if f not in FEATS: errs.append(f"{i}: feature {f}")
    tech = k["tech"].split()
    for t in tech:
        if t not in TECHS: errs.append(f"{i}: tech {t}")
    if len(k["gods"]) < 5: errs.append(f"{i}: gods")
    s = {
        "id": i, "name": k["one"], "plural": k["many"], "pool": True, "inspiration": k["insp"],
        "r": max(k.get("r", r0), .007 if r0 < .008 else 0), "density": max(k.get("density", dens), .9 if r0 < .01 else 0), "lifespan": life, "maturity": mat, "fertileUntil": fert, "generation": gen,
        "plagueResist": pres, "diffusion": pol[3], "research": 1.05 if k["lines"].get("lore", 1) >= 1.5 else 1.0,
        "traits": tr, "traitSpread": spread, "biomeAffinity": [round(a, 2) for a in aff], "underground": 1 if k.get("under") else 0,
        "voice": {"onsets": on, "vowels": vo, "codas": co, "placeSuffixes": pl, "houseStyle": "tails", "houseTails": tails},
        "lineBonus": k["lines"], "fractureMul": k.get("fracture", pol[4]), "plagueMul": k.get("plague", 1), "kinFeud": k.get("feud", 0),
        "govNames": pol[2], "nativeTribe": tribe,
        "archetypes": [{"name": a, "doctrine": d, "biomes": b.split()} for a, d, b in k["arche"]],
        "factionForms": pol[0], "tribeForms": pol[1], "color": k["color"],
        "gods": k["gods"], "faithBias": list(k["stance"]), "music": k["music"], "charges": k["charges"], "nativeTech": tech,
        "mapStyle": {"paper": k["paper"][0], "ink": k["paper"][1], "label": k["paper"][2]},
        "wreck": {"homelandKind": k["wreck"][0], "why": k["wreck"][1], "faith": k["wreck"][2], "scripture": k["wreck"][3]},
        "look": {"height": k["size"], "skin": [hexn(x) for x in k["skin"]], "features": feats, "ears": k["ears"], "beard": k["beard"]},
    }
    if pol[5]:
        if pol[5][0] == "craft": s["craftMedium"] = {"needs": pol[5][1], "medium": pol[5][2]}
        else: s["oralMedium"] = pol[5][1]
    species.append(s)
    vn, vo1, cond, eff = k["variant"]
    if cond not in CONDS: errs.append(f"{i}: condition {cond}")
    slug = re.sub(r"[^A-Z]+", "_", vn.upper()).strip("_")
    variants.append({"id": f"{i}__{slug}", "species": i, "name": vn, "one": vo1, "condition": cond, "generations": 3 if cond in ("mountain_rare", "iron_discipline") else 2, "effects": eff})

if errs:
    print("\n".join(errs)); sys.exit(1)
sp_path, va_path = os.path.join(DATA, "species.json"), os.path.join(DATA, "variants.json")
sp = json.load(open(sp_path)); va = json.load(open(va_path))
sp["species"] = [s for s in sp["species"] if not s.get("pool")] + species
va["variants"] = [v for v in va["variants"] if "__" not in v["id"]] + variants
json.dump(sp, open(sp_path, "w"), indent=1, ensure_ascii=False); open(sp_path, "a").write("\n")
json.dump(va, open(va_path, "w"), indent=1, ensure_ascii=False); open(va_path, "a").write("\n")
print(f"{len(species)} races, {len(variants)} variants written")
