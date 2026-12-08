"""Builds src/data/lifepowers.json: the god's hand on the living folk on screen (GAME_DESIGN §41.4).

Each power falls on a place: every being within `radius` tiles feels it at once (`needs`, `mode`, `meet`, `kill`),
new beings may come (`spawn`), and for `secs` seconds the place keeps the touch: its weather is `weather` and the
meetings there lean by `bias` (intent id or "tone:<tone>" -> weight multiplier). Moddable: edit and re-run.
"""
import json, os

V = lambda *ids, k: {i: k for i in ids}
def P(id, name, icon, cat, desc, kind="good", radius=2.5, secs=60, **kw):
    d = dict(id=id, name=name, icon=icon, cat=cat, kind=kind, desc=desc, radius=radius, secs=secs)
    d.update(kw); return d

VIOLENT = ["hunt", "pounce", "stalk", "menace", "roar", "burn", "carry_off", "swoop", "ambush", "brawl", "duel", "shoot"]
POWERS = [
  # ---- Hearts: how the folk who meet there treat each other
  P("cross_paths", "Cross Paths", "🤝", "hearts", "Everyone near the place notices everyone else at once, and each pair meets.", "neutral", radius=2, secs=0, meet=True),
  P("kindle_friendship", "Kindle Friendship", "💛", "hearts", "Those who meet here lean to warmth: greetings, gifts, shared bread, new friends.",
    bias={**V("greet", "chat", "gift", "share_food", "embrace", "befriend", "work_together", "play", "ask_name", k=6), "tone:violent": 0.1, "tone:tense": 0.3}, needs={"social": 0.3}),
  P("sow_rivalry", "Sow Rivalry", "💢", "hearts", "Old slights sharpen: quarrels, insults, challenges and grudges.", "ill",
    bias=V("quarrel", "insult", "threaten", "challenge", "disdain", "dominance", "scold", "brawl", k=5), needs={"mood": -0.2}),
  P("stir_love", "Stir Love", "💘", "hearts", "Hearts quicken: flirting, courting, dancing, embraces.",
    bias=V("flirt", "court", "embrace", "mate", "dance", "sing", "groom", k=8), needs={"mood": 0.2}),
  P("spark_trade", "Spark Trade", "💰", "hearts", "Everyone has something to sell: trade, barter, wagers and the odd swindle.", "neutral",
    bias=V("trade", "barter", "gift", "swindle", "gamble", "petition", k=7), needs={"greed": 0.3}),
  P("loosen_tongues", "Loosen Tongues", "🗣", "hearts", "News and rumour flow: gossip, tall tales, warnings, names asked.", "neutral",
    bias=V("gossip", "tell_tales", "chat", "ask_name", "warn", "ask_way", k=6)),
  P("stir_faith", "Stir Faith", "🙏", "hearts", "A holy hush: preaching, shared prayer, offerings and bows.",
    bias=V("preach", "pray_together", "pray_to", "offer", "bow", "alms", k=6), needs={"mood": 0.2}),
  P("share_wisdom", "Share Wisdom", "📖", "hearts", "Masters teach and the young listen; the curious sketch and study.",
    bias=V("teach", "learn_from", "sketch", "inspect", "tell_tales", k=7)),
  P("festival", "Festival", "🎉", "hearts", "A feast day falls on the place: song, dance, games and full plates.",
    bias=V("dance", "sing", "play", "gamble", "share_food", "frolic", "embrace", k=6), needs={"mood": 0.4, "social": 0.3, "hunger": -0.3}),
  P("make_peace", "Make Peace", "🕊", "hearts", "Blades stay sheathed: the angry step aside and the frightened are comforted.",
    bias={"tone:violent": 0.05, "tone:tense": 0.2, **V("protect", "embrace", "step_aside", "heal", "greet", k=3)}, needs={"fear": -0.3, "mood": 0.1}),
  P("stir_brawl", "Stir a Brawl", "👊", "hearts", "Tempers flare: shoves, sparring, fistfights and duels.", "ill",
    bias={**V("brawl", "duel", "spar", "challenge", "insult", k=6), "tone:violent": 2}),
  P("temptation", "Temptation", "🗝", "hearts", "Greed creeps in: thieves, swindlers and spies find their chance.", "ill",
    bias=V("rob", "pickpocket", "steal_food", "swindle", "spy", "gamble", k=6), needs={"greed": 0.4}),
  P("charity", "Charity", "🤲", "hearts", "Open hands: alms for the poor, healing for the hurt, food shared.",
    bias=V("alms", "heal", "share_food", "gift", "protect", "beg", k=6)),
  P("sorrow", "Sorrow", "😢", "hearts", "A grief settles on the place: the folk mourn together.", "ill",
    bias=V("mourn", "embrace", "pray_together", k=8), needs={"mood": -0.4}),
  P("call_to_arms", "Call to Arms", "📯", "hearts", "Drums in the air: rallies, recruiting, salutes and arrests.", "neutral",
    bias=V("rally", "recruit", "salute", "arrest", "spar", "protect", k=6)),
  P("wanderlust", "Wanderlust", "🧭", "hearts", "Travellers come down the road, asking the way and trading news.", "neutral",
    bias=V("ask_way", "follow_tracks", "ask_name", "inspect", "tell_tales", "trade", k=6), spawn={"what": "travellers", "n": 4}),
  # ---- Beasts: animals, mounts, monsters
  P("calm_beasts", "Calm the Wild", "😌", "beasts", "Beasts and monsters grow gentle: no hunting, no menace; they graze and groom.",
    bias={**V(*VIOLENT, k=0.08), **V("pet", "groom", "graze_near", "befriend", "sniff", "inspect", k=4)}, needs={"fear": -0.5, "mood": 0.2}),
  P("enrage_beasts", "Enrage the Wild", "😡", "beasts", "Beasts and monsters turn savage: stalking, roaring, pouncing.", "ill",
    bias=V("hunt", "pounce", "stalk", "menace", "roar", "dominance", "swoop", "burn", "carry_off", k=6), needs={"mood": -0.4}),
  P("bond_beasts", "Bond of Beast and Folk", "🪢", "beasts", "The wild comes to the hand: taming, petting, feeding and riding.",
    bias=V("tame", "pet", "feed_beast", "ride", "befriend", "groom", k=8)),
  P("call_hunt", "Call the Hunt", "🏹", "beasts", "Hunters take up the trail: tracks, traps, bows and the chase.", "neutral",
    bias=V("hunt", "shoot", "trap", "follow_tracks", "stalk", "share_kill", k=7)),
  P("summon_herd", "Summon a Herd", "🦌", "beasts", "A wild herd wanders in to graze, wary of everyone.", "neutral", spawn={"what": "herd", "n": 6}),
  P("summon_pack", "Summon a Pack", "🐺", "beasts", "A wolf pack slinks out of the wild, hungry.", "ill", spawn={"what": "pack", "n": 4}),
  P("mating_season", "Mating Season", "💞", "beasts", "The beasts court and pair; next spring there will be young.",
    bias=V("mate", "groom", "frolic", "court", "flirt", k=7)),
  P("stampede", "Stampede", "🐃", "beasts", "Terror runs through every beast near the place: they bolt.", "ill", mode="scatter", only="beast", needs={"fear": 0.6}),
  P("hunger", "Lean Times", "🍖", "beasts", "Bellies empty: begging, stealing food, hunting, sharing what is left.", "ill",
    bias=V("steal_food", "share_food", "hunt", "beg", "rob", k=4), needs={"hunger": 0.6}),
  P("lull", "Lull to Sleep", "💤", "beasts", "A drowsiness falls: everyone near stops where they stand and nods off.", "neutral", mode="freeze",
    bias={**V("nod", "step_aside", "greet", k=4), "tone:violent": 0.2}, needs={"fatigue": 0.7}),
  # ---- Skies: weather over the place
  P("sky_rain", "Rain", "🌧", "skies", "Soft rain over the place: folk shelter, fields drink.", "neutral", radius=4, secs=90, weather="rain"),
  P("sky_storm", "Storm", "⛈", "skies", "Thunder and wind: the folk run for shelter, beasts panic.", "ill", radius=4, secs=60, weather="storm",
    bias=V("hide", "flee", "protect", "warn", k=3), needs={"fear": 0.2}),
  P("sky_snow", "Snowfall", "❄", "skies", "Snow out of season: children play, the old shiver.", "neutral", radius=4, secs=90, weather="snow"),
  P("sky_heat", "Heatwave", "☀", "skies", "A heavy heat: tempers short, everyone tired and thirsty.", "ill", radius=4, secs=90, weather="heat",
    bias=V("quarrel", "share_food", "step_aside", k=2), needs={"fatigue": 0.3}),
  P("sky_fog", "Fog", "🌫", "skies", "A thick fog: thieves, spies and ambushers love it.", "neutral", radius=4, secs=70, weather="fog",
    bias=V("ambush", "pickpocket", "hide", "spy", "ask_way", k=3)),
  P("sky_clear", "Clear Skies", "🌤", "skies", "The clouds part; spirits lift.", radius=4, secs=90, weather="clear", needs={"mood": 0.2}),
  P("rainbow", "Rainbow", "🌈", "skies", "A rainbow over the place: wonder, prayer, song and sketches.", radius=4, secs=60, weather="clear",
    bias=V("pray_to", "sketch", "sing", "stare", "tell_tales", k=4), needs={"mood": 0.4}),
  P("eclipse", "Eclipse", "🌑", "skies", "The sun goes dark at noon: prayer, panic and prophets.", "ill", radius=5, secs=45,
    bias=V("pray_to", "pray_together", "flee", "hide", "preach", "embrace", k=5), needs={"fear": 0.4}),
  P("aurora", "Sky Lights", "✨", "skies", "Lights ripple over the place at night: everyone stops to stare and wonder.", radius=5, secs=60,
    bias=V("inspect", "stare", "sketch", "tell_tales", "pray_to", k=5), needs={"mood": 0.2}),
  # ---- Hand: the god's own touch
  P("scatter", "Scatter", "💨", "hand", "A gust of will: everyone near bolts away from the spot.", "neutral", radius=1.5, secs=0, mode="scatter", needs={"fear": 0.3}),
  P("gather", "Gather", "🫂", "hand", "Everyone near is drawn to the spot, and they meet.", "neutral", radius=2.5, secs=0, mode="gather", meet=True),
  P("freeze", "Stillness", "⏸", "hand", "Everyone near stands still for a moment.", "neutral", radius=2, secs=0, mode="freeze"),
  P("heal_all", "Healing Touch", "❤", "hand", "Every hurt near the place mends.", radius=2, secs=0, needs={"health": 0.8, "hurt": -1}),
  P("terrify", "Terror", "😱", "hand", "A dread with no name: everyone near flees screaming.", "ill", radius=2, secs=20, mode="scatter",
    bias=V("flee", "hide", "freeze", k=6), needs={"fear": 0.8}),
  P("embolden", "Courage", "🦁", "hand", "Hearts swell: the timid face what they fear.", radius=2, secs=40,
    bias=V("challenge", "protect", "rally", "scare_off", k=3), needs={"fear": -0.7, "mood": 0.2}),
  P("abundance", "Abundance", "🍞", "hand", "Food enough for everyone near, and to spare.", radius=2.5, secs=40,
    bias=V("share_food", "feed_beast", "gift", k=3), needs={"hunger": -0.9, "mood": 0.2}),
  P("pestilence", "Fever", "🤒", "hand", "A fever runs through everyone near; healers come.", "ill", radius=2, secs=40,
    bias=V("heal", "mourn", "pray_together", k=4), needs={"health": -0.35, "mood": -0.2}),
  P("lightning", "Lightning", "🌩", "hand", "A bolt strikes the one nearest the spot; those around flee.", "ill", radius=1, secs=0, kill=1, mode="scatter", needs={"fear": 0.6}),
  P("send_pilgrims", "Send Pilgrims", "🚶", "hand", "A band of pilgrims arrives, praying as they go.", radius=2, secs=40,
    bias=V("pray_together", "preach", "offer", "alms", "ask_way", k=4), spawn={"what": "pilgrims", "n": 5}),
]

CATS = [
  {"id": "hearts", "name": "Hearts", "icon": "💞"},
  {"id": "beasts", "name": "Beasts", "icon": "🐾"},
  {"id": "skies", "name": "Skies", "icon": "🌦"},
  {"id": "hand", "name": "Hand", "icon": "🖐"},
]

root = os.path.join(os.path.dirname(__file__), "..", "..")
enc = json.load(open(os.path.join(root, "src/data/encounters.json")))
known = {i["id"] for i in enc["intents"]}
for p in POWERS:
    for k in p.get("bias", {}):
        assert k.startswith("tone:") or k in known, (p["id"], k)
assert len({p["id"] for p in POWERS}) == len(POWERS)
out = {"_comment": "Built by scripts/encounters/lifepowers.py (§41.4): the god's hand on the living folk on screen.", "categories": CATS, "powers": POWERS}
json.dump(out, open(os.path.join(root, "src/data/lifepowers.json"), "w"), indent=1, ensure_ascii=False)
print(len(POWERS), "life powers")
