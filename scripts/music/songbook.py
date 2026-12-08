"""Builds src/data/songbook.json: the Arklandia Songbook (GAME_DESIGN §42).

500 songs in 16 fantasy styles. Each song is a recipe, not a recording: style, title, key, mode, tempo, meter,
form, progressions, lead and accompanying instruments and a seed. The player in src/ui/songbook.ts composes the
notes from the recipe the same way every time, so a song is always itself. Moddable: edit and re-run.
"""
import json, os, random

R = random.Random(1203)

# ---- styles: what each kind of song sounds like ----------------------------------------------------------------
# lead / counter / accomp / bass are instrument ids the player knows; perc is a drum pattern id;
# mood tags let the player follow the world (war, dark, sea, dragon, peace, feast, holy)
STYLES = {
 "tavern":  dict(name="Tavern song", modes=["mixolydian", "dorian", "ionian"], bpm=[112, 138], meters=["6/8", "4/4"], lead=["fiddle", "whistle", "flute"], counter=["whistle", "fiddle", "dulcimer"], accomp=["lute_strum", "lute_arp"], bass=["pluck_bass"], perc=["bodhran", "tambourine"], mood=["feast", "peace"], forms=["AABB", "AABBA", "ABAB"]),
 "reel":    dict(name="Festival reel", modes=["ionian", "mixolydian", "dorian"], bpm=[124, 148], meters=["4/4", "6/8"], lead=["fiddle", "whistle", "pipes"], counter=["fiddle", "dulcimer", "whistle"], accomp=["lute_strum", "dulcimer_arp"], bass=["pluck_bass", "drone"], perc=["bodhran", "tambourine"], mood=["feast"], forms=["AABB", "AABBCC", "ABAB"]),
 "lament":  dict(name="Lament", modes=["aeolian", "dorian", "phrygian"], bpm=[54, 72], meters=["3/4", "4/4"], lead=["fiddle", "low_whistle", "voice"], counter=["cello", "harp"], accomp=["harp_arp", "strings"], bass=["cello"], perc=["none"], mood=["dark", "peace"], forms=["ABA", "AABA", "ABAB"]),
 "ballad":  dict(name="Harp ballad", modes=["dorian", "aeolian", "ionian", "mixolydian"], bpm=[66, 90], meters=["3/4", "4/4", "6/8"], lead=["voice", "flute", "harp"], counter=["harp", "fiddle", "flute"], accomp=["harp_arp", "lute_arp"], bass=["harp_bass", "cello"], perc=["none", "frame_soft"], mood=["peace"], forms=["AABA", "ABAB", "AABB"]),
 "elven":   dict(name="Elven air", modes=["lydian", "ionian", "pentatonic"], bpm=[60, 84], meters=["3/4", "4/4"], lead=["flute", "voice", "bells"], counter=["harp", "bells", "flute"], accomp=["harp_arp", "choir"], bass=["drone", "harp_bass"], perc=["none", "chimes"], mood=["peace", "holy"], forms=["ABA", "AABA", "ABAC"]),
 "forge":   dict(name="Dwarven forge hymn", modes=["aeolian", "phrygian", "minorPent"], bpm=[72, 96], meters=["4/4"], lead=["horn", "low_voice", "cello"], counter=["horn", "low_whistle"], accomp=["low_choir", "strings"], bass=["cello", "drone"], perc=["anvil", "march"], mood=["war", "peace"], forms=["AABA", "ABAB", "AABB"]),
 "march":   dict(name="March", modes=["ionian", "mixolydian", "aeolian"], bpm=[96, 116], meters=["4/4"], lead=["horn", "pipes", "fiddle"], counter=["horn", "whistle", "fiddle"], accomp=["strings", "lute_strum"], bass=["cello", "pluck_bass"], perc=["march"], mood=["war"], forms=["AABB", "ABAB", "AABA"]),
 "battle":  dict(name="Battle anthem", modes=["aeolian", "phrygian", "dorian"], bpm=[118, 144], meters=["4/4", "6/8"], lead=["horn", "fiddle", "low_voice"], counter=["strings_lead", "horn"], accomp=["strings", "low_choir"], bass=["cello"], perc=["war_drums"], mood=["war"], forms=["ABAB", "AABB", "ABAC"]),
 "dragon":  dict(name="Dragon epic", modes=["phrygian", "aeolian", "phrygianDominant"], bpm=[80, 108], meters=["4/4", "3/4"], lead=["horn", "low_voice", "strings_lead"], counter=["horn", "bells"], accomp=["low_choir", "strings"], bass=["cello", "drone"], perc=["timpani"], mood=["dragon", "war"], forms=["ABAB", "ABAC", "AABA"]),
 "shanty":  dict(name="Sea shanty", modes=["dorian", "mixolydian", "aeolian"], bpm=[88, 112], meters=["6/8", "4/4"], lead=["voice", "fiddle", "whistle"], counter=["whistle", "fiddle"], accomp=["lute_strum", "strings"], bass=["pluck_bass", "drone"], perc=["stomp"], mood=["sea", "feast"], forms=["ABAB", "AABB", "ABA"]),
 "court":   dict(name="Court dance", modes=["ionian", "dorian", "aeolian"], bpm=[84, 108], meters=["3/4", "4/4"], lead=["recorder", "fiddle", "harp"], counter=["recorder", "lute_lead", "fiddle"], accomp=["lute_arp", "harp_arp"], bass=["cello", "pluck_bass"], perc=["tabor", "none"], mood=["peace", "feast"], forms=["AABB", "ABAB", "AABA"]),
 "lullaby": dict(name="Lullaby", modes=["ionian", "pentatonic", "aeolian"], bpm=[50, 66], meters=["3/4", "6/8"], lead=["bells", "flute", "voice"], counter=["harp", "bells"], accomp=["harp_arp", "strings"], bass=["harp_bass", "drone"], perc=["none"], mood=["peace", "dark"], forms=["ABA", "AABA"]),
 "mystic":  dict(name="Mystic air", modes=["lydian", "phrygian", "dorian"], bpm=[56, 76], meters=["4/4", "3/4"], lead=["bells", "voice", "low_whistle"], counter=["bells", "flute"], accomp=["choir", "strings"], bass=["drone"], perc=["chimes", "none"], mood=["holy", "dark"], forms=["ABA", "ABAC", "AABA"]),
 "pilgrim": dict(name="Pilgrim chant", modes=["dorian", "aeolian", "mixolydian"], bpm=[60, 80], meters=["4/4", "3/4"], lead=["voice", "low_voice", "recorder"], counter=["low_voice", "fiddle"], accomp=["choir", "low_choir"], bass=["drone"], perc=["frame_soft", "none"], mood=["holy", "peace"], forms=["AABA", "ABAB", "ABA"]),
 "hunt":    dict(name="Hunting song", modes=["mixolydian", "ionian", "dorian"], bpm=[104, 128], meters=["6/8"], lead=["horn", "whistle", "fiddle"], counter=["horn", "fiddle"], accomp=["lute_strum", "strings"], bass=["pluck_bass"], perc=["bodhran"], mood=["peace", "feast"], forms=["AABB", "ABAB"]),
 "desert":  dict(name="Desert caravan", modes=["phrygianDominant", "phrygian", "minorPent"], bpm=[84, 112], meters=["4/4", "6/8"], lead=["reed", "fiddle", "voice"], counter=["dulcimer", "reed"], accomp=["dulcimer_arp", "lute_arp"], bass=["drone", "pluck_bass"], perc=["darbuka"], mood=["peace", "war"], forms=["ABAB", "AABA", "ABAC"]),
}
STYLE_COUNT = {"tavern": 40, "reel": 32, "lament": 34, "ballad": 38, "elven": 34, "forge": 28, "march": 28, "battle": 32, "dragon": 30, "shanty": 30, "court": 30, "lullaby": 28, "mystic": 32, "pilgrim": 28, "hunt": 28, "desert": 28}
assert sum(STYLE_COUNT.values()) == 500, sum(STYLE_COUNT.values())

# ---- titles: original, from word pools ----------------------------------------------------------------------------
PLACES = ["Ashgrove", "Hollowmere", "Emberfell", "Stonewatch", "Wyrmhold", "Brightwater", "Thornvale", "Greyhaven", "Duskmoor", "Ironreach", "Saltmarsh", "Highcairn", "Elderwood", "Mistfen", "Redcliff", "Starfall", "Coldharbour", "Ravensgate", "Willowmere", "Sunderby", "Blackbarrow", "Goldenreach", "Frostmark", "Oakenshaw", "Silverbrook", "Cinderhold", "Westwyke", "Moonhollow", "Lanternby", "Harrowdeep", "Kestrel Point", "the Ninefold Isles", "the Ash Road", "the Burning Peaks", "the Old Country", "the Sunken Shore", "the Far Marches", "the Glass Desert", "the Deep Halls", "the Weeping Hills"]
NAMES = ["Fay", "Lucy", "Tilda", "Orrin", "Maelis", "Bram", "Iselde", "Corwen", "Nessa", "Hallam", "Ysolde", "Taran", "Wren", "Edric", "Saffi", "Gideon", "Rhosyn", "Alder", "Mira", "Tobin", "Elowen", "Garrick", "Isolt", "Pell", "Ondine", "Fenwick", "Ilsa", "Rowan", "Brannoc", "Liesl", "Cael", "Morwen", "Dunstan", "Aveline", "Hob", "Sigrun", "Teodor", "Maren", "Quill", "Yarrow"]
ADJ = ["Silver", "Crooked", "Merry", "Drowned", "Golden", "Wandering", "Burning", "Hollow", "Laughing", "Broken", "Wild", "Hidden", "Lonely", "Iron", "Red", "Rising", "Last", "Sleeping", "Restless", "Bright", "Grey", "Weary", "Gallant", "Faithful", "Bitter", "Gentle", "Lost", "Brave", "Sunlit", "Moonlit"]
NOUNS = ["Lantern", "Kettle", "Stag", "Raven", "Tide", "Anvil", "Crown", "Ember", "Willow", "Harp", "Banner", "Wyrm", "Hearth", "Ferryman", "Shepherd", "Candle", "Mill", "Bridge", "Bell", "Oak", "Fox", "Ship", "Hammer", "Rose", "Sparrow", "Wolf", "Tower", "Ring", "Road", "Well", "Feather", "Thorn", "Comet", "Lark", "Hound", "Gate", "Arrow", "Shield", "Plough", "Cradle"]
COLORS = ["Scarlet", "Ashen", "Emerald", "Sable", "Ivory", "Amber", "Azure", "Crimson", "Violet", "Golden", "Silver", "Copper"]
FOLK = ["Ironfoot Clans", "Lantern Guard", "Free Companies", "Seven Houses", "Ember Legion", "Grey Riders", "Tide Lords", "Mountain Kings", "Hearth Wardens", "Dragon Riders", "Thornwood Bowmen", "Saltmarsh Militia"]
INN = ["Drowsy Dragon", "Crooked Kettle", "Three Lanterns", "Wandering Goose", "Iron Tankard", "Laughing Wyrm", "Golden Hind", "Sleeping Giant", "Rusty Anvil", "Merry Ferryman"]

T = {
 "tavern":  ["The {adj} {noun}", "{name}'s Jig", "A Round at the {inn}", "Last Call at the {inn}", "The {noun} and the {noun2}", "Down the Road to {place}", "{name} Spilled the Ale", "Fill the Cup, {name}", "The Fiddler of {place}", "Coins for the {noun}"],
 "reel":    ["{name}'s Reel", "The {adj} Reel", "Harvest at {place}", "Lanterns over {place}", "The {noun} Reel", "Midsummer at {place}", "Dancing on the {noun}", "The {adj} Maid of {place}", "Bonfire Night at {place}", "The Spinning {noun}"],
 "lament":  ["Lament for {place}", "The Last {noun}", "{name}, Who Did Not Return", "Ashes of {place}", "The {adj} Hearth", "Snow on {place}", "When the {noun} Fell", "Farewell to {place}", "The Empty {noun}", "Lament of the {adj} {noun}"],
 "ballad":  ["The Ballad of {name}", "{name} and the {noun}", "The {adj} Knight of {place}", "{name}'s Promise", "The Maid of {place}", "Under the {noun} Tree", "A Song for {name}", "The Ferry at {place}", "{name} the {adj}", "The Long Road from {place}"],
 "elven":   ["Starlight on {place}", "The {color} Leaves", "Moonwell of {place}", "Song of the {adj} Willow", "Where the {noun} Sleeps", "Dawn over {place}", "The {color} Glade", "{name} Among the Stars", "Silverbough", "The Evening Star of {place}"],
 "forge":   ["Hammer of {place}", "Song of the {adj} Anvil", "The Deep Halls of {place}", "Ore and Ember", "Hymn of the {color} Forge", "Down in {place}", "The Mountain King's Hall", "Stone Remembers", "The {adj} Seam", "Fire Beneath {place}"],
 "march":   ["March of the {folk}", "{place} Rising", "The {color} Banner", "To {place}, Forward", "The {folk} Return", "Drums on the Road to {place}", "{name}'s March", "The {adj} Company", "Muster at {place}", "Standard of the {folk}"],
 "battle":  ["The Siege of {place}", "Blood on {place} Field", "The {adj} Charge", "Shields at {place}", "The Fall of {place}", "Storm the {noun}", "{name}'s Last Stand", "Steel and {noun}", "The Breaking of {place}", "Hold the {noun}"],
 "dragon":  ["Wings over {place}", "The {color} Wyrm", "The Burning Year", "Flight of the {adj} Drake", "{name} and the Dragon", "Fire on {place}", "The Brood of {place}", "Egg in the Forge", "The Dragon Calendar", "When the Flights Come to {place}"],
 "shanty":  ["Haul Away for {place}", "The {adj} Tide", "Leave Her, {name}", "Seaworm Off the Bow", "The {color} Sails", "Rolling Down to {place}", "The {noun} of {place}", "Blow, Ye Winds of {place}", "The Wreck of the {noun}", "{name} the Bosun"],
 "court":   ["Pavane for Lady {name}", "The {color} Court", "Galliard of {place}", "The {adj} Queen", "A Dance for {name}", "The Masque at {place}", "Lord {name}'s Measure", "The {noun} Ball", "Allemande of the {color} Rose", "The Queen's {noun}"],
 "lullaby": ["Hush, Little {noun}", "Lullaby of the {noun}", "Sleep Now, {name}", "The {adj} Cradle", "Stars over {place}", "The Moon Rocks the {noun}", "Dream of {place}", "Nightlight", "The Little {noun}", "Softly, {name}"],
 "mystic":  ["Song of the {adj} {noun}", "The {color} Rune", "Moonwell", "The Seer of {place}", "Whispers in {place}", "The Ninth Element", "Gift of {name}", "The {color} Flame", "Starchart", "The Gate at {place}"],
 "pilgrim": ["Road to {place}", "Candles at {place}", "Hymn of the {adj} {noun}", "The Hearth Book", "Bell of {place}", "The Pilgrim {name}", "Psalm for {place}", "The {color} Shrine", "Vespers at {place}", "Prayer of the {folk}"],
 "hunt":    ["The {adj} Stag", "Horns in {place} Wood", "The Hounds of {name}", "Morning of the Hunt", "The {noun} Chase", "Over {place} Moor", "{name}'s Horn", "The {adj} Boar", "Tally Ho, {place}", "The Huntsman of {place}"],
 "desert":  ["Dunes of {place}", "The {color} Caravan", "Oasis of {name}", "Glass and Sand", "The Spice Road", "Mirage over {place}", "The {adj} Well", "Night Market at {place}", "Star Road to {place}", "The Salt Queen"],
}

def title(style, used):
    for _ in range(400):
        t = R.choice(T[style]).format(adj=R.choice(ADJ), noun=R.choice(NOUNS), noun2=R.choice(NOUNS), name=R.choice(NAMES), place=R.choice(PLACES), color=R.choice(COLORS), folk=R.choice(FOLK), inn=R.choice(INN))
        if t not in used:
            used.add(t); return t
    raise SystemExit("ran out of titles for " + style)

songs, used = [], set()
for style, n in STYLE_COUNT.items():
    st = STYLES[style]
    for i in range(n):
        meter = R.choice(st["meters"])
        songs.append(dict(
            id=f"{style}-{i + 1:02d}", title=title(style, used), style=style,
            root=R.randint(50, 57), mode=R.choice(st["modes"]), bpm=R.randint(*st["bpm"]), meter=meter,
            form=R.choice(st["forms"]), lead=R.choice(st["lead"]), counter=R.choice(st["counter"]),
            accomp=R.choice(st["accomp"]), bass=R.choice(st["bass"]), perc=R.choice(st["perc"]),
            seed=R.randrange(1, 2**31)))
R.shuffle(songs)
for i, s in enumerate(songs): s["n"] = i + 1
root = os.path.join(os.path.dirname(__file__), "..", "..")
out = {"_comment": "The Arklandia Songbook (§42), built by scripts/music/songbook.py. Each song is a recipe the player composes the same way every time. Moddable.",
       "styles": {k: dict(name=v["name"], mood=v["mood"]) for k, v in STYLES.items()}, "songs": songs}
json.dump(out, open(os.path.join(root, "src/data/songbook.json"), "w"), ensure_ascii=False, separators=(",", ":"))
print(len(songs), "songs,", len(used), "titles")
