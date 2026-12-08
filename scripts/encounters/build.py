# Builds src/data/encounters.json: the encounter grammar (§41.2). Hand-written tables, expanded and validated here.
# Each intent: who may attempt it on whom, how much each trait / need / situation pulls towards it (weights are
# exponents: score = base * exp(sum w*feature)), the skill contest, the target's possible responses, the effects
# of success and failure, and several phrasings. The engine (src/sim/encounters.ts) combines intent x manner x
# response x outcome x context into the encounter and its sentence.
import json, os
P, B, C, D = "person", "beast", "creature", "dragon"
ALL = [P, B, C, D]
I = []
def intent(id, icon, actor, target, verbs, w, contest="", resist="", hostile=False, p=0.6, ok=None, bad=None, resp=None, imp=0, solo=False, tone="neutral"):
    I.append(dict(id=id, icon=icon, actor=actor, target=target, verbs=verbs, w=w, contest=contest, resist=resist, hostile=hostile, p=p,
                  ok=ok or {}, bad=bad or {}, resp=resp or ["accept", "refuse"], imp=imp, tone=tone))

# ---- people with people ---------------------------------------------------------------------------------------------
intent("greet", "👋", [P], [P], ["greeted", "called a greeting to", "raised a hand to"], {"base": 1.2, "empathy": 1, "rel": 1, "sameRealm": 0.6, "atWar": -3, "fear": -1}, "empathy", p=0.85,
       ok={"rel": 0.05, "mood": 0.05}, bad={"rel": -0.03}, resp=["accept", "welcome", "ignore_pointedly", "suspicious", "laugh"])
intent("nod", "🙂", [P], [P], ["nodded to", "tipped a head to", "gave a curt nod to"], {"base": 1.0, "leadership": 0.5, "stranger": 0.6, "atWar": -2}, "", p=0.9,
       ok={"rel": 0.02}, bad={}, resp=["accept", "ignore_pointedly", "welcome"])
intent("chat", "💬", [P], [P], ["fell to talking with", "chatted with", "passed the time with"], {"base": 1.0, "empathy": 0.8, "curiosity": 0.6, "social": 1.5, "rel": 1.2, "atWar": -3, "place_town": 0.5}, "empathy",
       ok={"rel": 0.08, "mood": 0.08, "social": -0.3}, bad={"rel": -0.04, "mood": -0.03}, resp=["accept", "welcome", "refuse", "misunderstand", "laugh", "haggle"])
intent("gossip", "🗣", [P], [P], ["gossiped with", "traded rumours with", "whispered news to"], {"base": 0.6, "cunning": 1, "social": 1, "rel": 1, "sameRealm": 0.8, "atWar": -3}, "cunning",
       ok={"rel": 0.06, "learn": 1}, bad={"rel": -0.06}, resp=["accept", "welcome", "suspicious", "refuse", "betray"])
intent("tell_tales", "📜", [P], [P], ["told old tales to", "recited the founding story to", "sang the deeds of heroes to"], {"base": 0.4, "piety": 0.5, "curiosity": 0.6, "role_elder": 1.5, "t_child": 1.5, "season_0": 0.6}, "leadership",
       ok={"rel": 0.08, "mood": 0.1, "learn": 1}, bad={"mood": -0.02}, resp=["accept", "welcome", "laugh", "ignore_pointedly"])
intent("trade", "⚖", [P], [P], ["offered to trade with", "haggled with", "laid out wares before"], {"base": 0.8, "greed": 1.5, "cunning": 0.6, "role_trader": 2, "place_town": 0.6, "stranger": 0.4, "atWar": -2}, "cunning",
       ok={"rel": 0.06, "greed": -0.4, "gift": 1}, bad={"rel": -0.05, "greed": 0.1}, resp=["accept", "haggle", "refuse", "suspicious", "betray", "welcome"])
intent("barter", "🧺", [P], [P], ["bartered {goods} with", "swapped {goods} with"], {"base": 0.6, "greed": 1, "hunger": 0.8, "place_fields": 0.5, "atWar": -2}, "cunning",
       ok={"rel": 0.05, "hunger": -0.2, "gift": 1}, bad={"rel": -0.04}, resp=["accept", "haggle", "refuse", "laugh"])
intent("gift", "🎁", [P], [P], ["gave {gift} to", "pressed {gift} into the hands of"], {"base": 0.4, "empathy": 1.4, "rel": 1.5, "kin": 1, "greed": -1.5}, "empathy", p=0.8,
       ok={"rel": 0.18, "mood": 0.15, "gift": 1}, bad={"rel": -0.05}, resp=["accept", "welcome", "refuse", "suspicious", "reciprocate"])
intent("share_food", "🍞", [P], [P, B], ["shared {food} with", "broke bread with", "split a meal with"], {"base": 0.5, "empathy": 1.2, "t_hunger": 2, "rel": 1, "season_3": 0.6, "atWar": -2}, "empathy", p=0.85,
       ok={"rel": 0.15, "t_hunger": -0.5, "mood": 0.1}, bad={"rel": -0.03}, resp=["accept", "welcome", "refuse", "reciprocate", "suspicious"])
intent("ask_way", "🧭", [P], [P], ["asked the way of", "asked directions from"], {"base": 0.5, "curiosity": 0.8, "stranger": 1.2, "place_wild": 0.8, "weather_fog": 1}, "empathy", p=0.75,
       ok={"rel": 0.04, "learn": 1}, bad={"rel": -0.02, "fear": 0.05}, resp=["accept", "misunderstand", "betray", "refuse", "welcome"])
intent("warn", "⚠", [P], [P], ["warned {target} of danger", "shouted a warning to"], {"base": 0.2, "fear": 2, "empathy": 1, "danger_near": 3, "weather_storm": 1}, "leadership", p=0.8,
       ok={"rel": 0.1, "t_fear": 0.2}, bad={"t_fear": 0.1}, resp=["accept", "laugh", "flee", "freeze", "suspicious"])
intent("flirt", "💕", [P], [P], ["flirted with", "made eyes at", "teased {target} warmly"], {"base": 0.4, "social": 1.2, "adult_pair": 2, "opp_sex": 0.8, "sameSpecies": 1.2, "kin": -9, "spouse_other": -1.5, "rel": 0.8, "season_1": 0.8}, "empathy", p=0.45,
       ok={"rel": 0.15, "mood": 0.2, "bond": "smitten"}, bad={"rel": -0.06, "mood": -0.1}, resp=["accept", "welcome", "laugh", "refuse", "reciprocate", "ignore_pointedly"])
intent("court", "💐", [P], [P], ["courted", "brought flowers to", "asked to walk out with"], {"base": 0.15, "social": 1, "adult_pair": 3, "opp_sex": 1, "sameSpecies": 1, "kin": -9, "rel": 2.5, "spouse_other": -3}, "empathy", p=0.5, imp=1,
       ok={"rel": 0.25, "mood": 0.25, "bond": "lovers", "together": 1}, bad={"rel": -0.1, "mood": -0.2}, resp=["accept", "welcome", "refuse", "laugh", "haggle"])
intent("embrace", "🤗", [P], [P], ["embraced", "threw arms around", "clasped hands with"], {"base": 0.2, "kin": 3, "rel": 2.5, "empathy": 0.8}, "", p=0.95,
       ok={"rel": 0.1, "mood": 0.2, "social": -0.4}, bad={}, resp=["accept", "welcome", "cry", "laugh"])
intent("recognize_kin", "👪", [P], [P], ["recognised a cousin in", "knew {target} for kin"], {"base": 0.05, "kin": 5, "met0": 1.5}, "curiosity", p=0.9, imp=1,
       ok={"rel": 0.3, "mood": 0.25, "bond": "kin"}, bad={"rel": 0.05}, resp=["accept", "cry", "suspicious", "welcome"])
intent("quarrel", "💢", [P], [P], ["quarrelled with", "argued hotly with", "bickered with"], {"base": 0.3, "ambition": 0.8, "neg": 2, "greed": 0.8, "empathy": -1, "weather_heat": 0.6, "hunger": 0.6}, "cunning",
       ok={"rel": -0.08, "t_mood": -0.1}, bad={"rel": -0.12, "mood": -0.1}, resp=["counter", "refuse", "laugh", "escalate", "submit", "call_for_help"], tone="tense")
intent("insult", "🤬", [P], [P], ["insulted", "mocked", "spat at the feet of"], {"base": 0.15, "neg": 2.2, "atWar": 1.5, "empathy": -1.5, "otherSpecies": 0.6, "cunning": 0.4}, "cunning",
       ok={"rel": -0.2, "t_mood": -0.2, "mood": 0.05}, bad={"rel": -0.15, "mood": -0.15}, resp=["counter", "escalate", "ignore_pointedly", "laugh", "cry", "call_for_help"], hostile=True, tone="tense")
intent("threaten", "🗡", [P], [P], ["threatened", "drew steel on", "menaced"], {"base": 0.1, "neg": 2, "atWar": 2, "courage": 1, "stronger_self": 1.2, "empathy": -1.5}, "courage", hostile=True, p=0.5,
       ok={"t_fear": 0.4, "rel": -0.2, "greed": -0.1}, bad={"rel": -0.2, "fear": 0.2}, resp=["submit", "flee", "escalate", "counter", "call_for_help", "freeze", "laugh"], tone="tense")
intent("challenge", "⚔", [P], [P], ["challenged {target} to a contest", "dared {target} to wrestle"], {"base": 0.15, "ambition": 1.5, "courage": 1, "role_soldier": 1, "role_hero": 2, "rel": 0.2, "neg": 1}, "courage", p=0.5,
       ok={"rel": 0.05, "mood": 0.2, "t_mood": -0.1, "renown": 1}, bad={"mood": -0.2, "t_mood": 0.1}, resp=["accept", "refuse", "laugh", "escalate", "submit"])
intent("spar", "🤺", [P], [P], ["sparred with", "drilled blades with"], {"base": 0.3, "role_soldier": 2.5, "trole_soldier": 2, "sameRealm": 1.2, "rel": 0.8}, "courage", p=0.6,
       ok={"rel": 0.08, "learn": 1, "hurt": 0.02}, bad={"hurt": 0.05, "t_hurt": 0.02}, resp=["accept", "welcome", "laugh", "refuse"])
intent("brawl", "👊", [P], [P], ["started a brawl with", "threw a punch at", "shoved"], {"base": 0.08, "neg": 2.5, "courage": 1, "empathy": -1.5, "ambition": 0.5, "atWar": 1, "witnesses": 0.3}, "courage", hostile=True, p=0.5, imp=1,
       ok={"t_hurt": 0.2, "rel": -0.3, "hurt": 0.05}, bad={"hurt": 0.2, "rel": -0.25}, resp=["escalate", "counter", "flee", "submit", "call_for_help"], tone="violent")
intent("duel", "⚔", [P], [P], ["called {target} out to a duel", "fought a duel with"], {"base": 0.02, "neg": 3, "role_hero": 2, "role_soldier": 0.8, "ambition": 1.5, "courage": 1.5, "atWar": 1.5}, "courage", hostile=True, p=0.5, imp=2,
       ok={"t_hurt": 0.6, "renown": 2, "rel": -0.4}, bad={"hurt": 0.6, "rel": -0.4}, resp=["accept", "refuse", "flee", "submit", "escalate"], tone="violent")
intent("ambush", "🏹", [P], [P], ["ambushed", "fell upon", "sprang out at"], {"base": 0.01, "atWar": 4, "cunning": 1.5, "place_forest": 1, "weather_fog": 1, "trole_soldier": 0.6}, "cunning", hostile=True, p=0.55, imp=2,
       ok={"t_hurt": 0.7, "greed": -0.3, "gift": 1}, bad={"hurt": 0.4, "flee": 1}, resp=["escalate", "flee", "surrender", "call_for_help", "freeze"], tone="violent")
intent("rob", "💰", [P], [P], ["robbed", "held up", "demanded the purse of"], {"base": 0.03, "greed": 2.5, "empathy": -2, "hunger": 1, "piety": -1, "place_wild": 1.2, "weaker_t": 1, "stranger": 0.8}, "courage", hostile=True, p=0.45, imp=1,
       ok={"greed": -0.6, "t_mood": -0.3, "t_fear": 0.3, "rel": -0.5, "gift": 1}, bad={"hurt": 0.3, "rel": -0.4}, resp=["surrender", "escalate", "flee", "call_for_help", "bargain", "laugh"], tone="tense")
intent("pickpocket", "🤏", [P], [P], ["picked the pocket of", "lifted a purse from", "slipped a hand into the satchel of"], {"base": 0.05, "greed": 2, "cunning": 2, "empathy": -1.5, "place_town": 1.2, "witnesses": 0.4}, "cunning", resist="curiosity", hostile=True, p=0.55,
       ok={"greed": -0.4, "gift": 1}, bad={"rel": -0.4, "hurt": 0.1, "renown": -1}, resp=["ignore_pointedly", "call_for_help", "escalate", "laugh"], tone="tense")
intent("swindle", "🎲", [P], [P], ["swindled", "sold a false charm to", "cheated at dice"], {"base": 0.05, "cunning": 2.2, "greed": 1.8, "empathy": -1.2, "stranger": 1, "place_town": 0.8}, "cunning", resist="cunning", hostile=True, p=0.5,
       ok={"greed": -0.4, "t_mood": -0.1, "gift": 1}, bad={"rel": -0.35, "hurt": 0.1}, resp=["accept", "suspicious", "escalate", "laugh", "call_for_help"])
intent("gamble", "🎲", [P], [P], ["gambled at knucklebones with", "wagered on a cockfight with"], {"base": 0.25, "greed": 1.2, "ambition": 0.6, "place_town": 0.8, "rel": 0.4, "role_soldier": 0.7}, "cunning", p=0.5,
       ok={"greed": -0.3, "mood": 0.2, "t_mood": -0.05}, bad={"mood": -0.15, "greed": 0.2}, resp=["accept", "welcome", "haggle", "refuse", "betray"])
intent("beg", "🙏", [P], [P], ["begged alms of", "held out a bowl to"], {"base": 0.05, "hunger": 2.5, "health_low": 1.5, "greed": 0.4, "ambition": -1, "place_town": 1, "trole_ruler": 0.8}, "empathy", resist="", p=0.5,
       ok={"hunger": -0.4, "mood": 0.15, "rel": 0.05}, bad={"mood": -0.15}, resp=["accept", "refuse", "ignore_pointedly", "welcome", "laugh"])
intent("alms", "🪙", [P], [P], ["gave alms to", "dropped coins in the bowl of"], {"base": 0.05, "empathy": 1.8, "piety": 1.2, "t_hunger": 2, "greed": -1.5}, "", p=0.95,
       ok={"rel": 0.15, "t_hunger": -0.3, "mood": 0.1}, bad={}, resp=["accept", "welcome", "cry"])
intent("preach", "📿", [P], [P], ["preached to", "spoke of the faith to", "read scripture aloud to"], {"base": 0.15, "piety": 2.5, "role_priest": 3, "otherFaith": 1.2, "leadership": 0.6}, "piety", resist="piety", p=0.4,
       ok={"convert": 1, "rel": 0.1}, bad={"rel": -0.1}, resp=["accept", "refuse", "laugh", "suspicious", "escalate", "welcome"])
intent("pray_together", "🛐", [P], [P], ["prayed beside", "knelt in prayer with", "lit a candle with"], {"base": 0.2, "piety": 2, "sameFaith": 2, "health_low": 1, "fear": 1, "weather_storm": 0.8}, "piety", p=0.9,
       ok={"rel": 0.12, "mood": 0.15, "fear": -0.3}, bad={}, resp=["accept", "welcome", "cry"])
intent("heal", "🩹", [P], [P, B], ["bound the wounds of", "tended", "brewed a poultice for"], {"base": 0.1, "empathy": 1.5, "t_hurt_now": 3, "role_priest": 1, "role_mage": 1.2}, "curiosity", p=0.65,
       ok={"t_heal": 0.35, "rel": 0.25}, bad={"t_hurt": 0.05}, resp=["accept", "welcome", "suspicious", "cry"])
intent("teach", "📖", [P], [P], ["taught {craft} to", "showed {target} the trick of {craft}"], {"base": 0.2, "leadership": 1.2, "curiosity": 0.6, "role_elder": 1.5, "t_child": 2, "rel": 0.6}, "leadership", p=0.65,
       ok={"learn": 1, "rel": 0.12}, bad={"rel": -0.02, "mood": -0.05}, resp=["accept", "welcome", "misunderstand", "refuse", "laugh"])
intent("learn_from", "🎓", [P], [P], ["asked to learn {craft} from", "watched {target} at work and asked questions"], {"base": 0.2, "curiosity": 2, "role_child": 1.4, "trole_elder": 1.2, "trole_mage": 1.4}, "curiosity", p=0.6,
       ok={"learn": 1, "rel": 0.1}, bad={"mood": -0.05}, resp=["accept", "welcome", "refuse", "laugh"])
intent("recruit", "🚩", [P], [P], ["tried to recruit", "urged {target} to take up arms"], {"base": 0.05, "role_soldier": 1.5, "role_ruler": 1.5, "leadership": 2, "atWarAny": 1.5, "sameRealm": 1}, "leadership", resist="courage", p=0.4,
       ok={"together": 1, "rel": 0.1}, bad={"rel": -0.05}, resp=["accept", "refuse", "flee", "haggle", "laugh"])
intent("arrest", "⛓", [P], [P], ["seized", "tried to arrest", "laid hands on"], {"base": 0.02, "role_soldier": 2, "atWar": 2, "otherRealm": 1.5, "neg": 1.5, "leadership": 0.6}, "courage", hostile=True, p=0.5, imp=1,
       ok={"t_fear": 0.4, "rel": -0.4, "captive": 1}, bad={"hurt": 0.2, "rel": -0.3}, resp=["surrender", "escalate", "flee", "bargain", "call_for_help"], tone="tense")
intent("demand_toll", "🚧", [P], [P], ["demanded a toll from", "barred the road to"], {"base": 0.05, "role_soldier": 1.5, "greed": 1.5, "otherRealm": 1.2, "place_wild": 0.8, "place_river": 1}, "leadership", resist="courage", p=0.6,
       ok={"greed": -0.3, "rel": -0.1, "gift": 1}, bad={"rel": -0.2}, resp=["accept", "haggle", "escalate", "refuse", "flee"], tone="tense")
intent("bow", "🙇", [P], [P], ["bowed low before", "knelt to", "doffed a cap to"], {"base": 0.1, "trole_ruler": 4, "trole_hero": 2, "sameRealm": 1.5, "leadership": -0.6, "piety": 0.4}, "", p=0.95,
       ok={"rel": 0.08, "t_mood": 0.05}, bad={}, resp=["accept", "ignore_pointedly", "welcome"])
intent("petition", "📜", [P], [P], ["petitioned", "brought a grievance before", "begged justice of"], {"base": 0.05, "trole_ruler": 4, "sameRealm": 1.5, "hunger": 1, "neg_other": 1, "ambition": 0.5}, "leadership", resist="empathy", p=0.5, imp=1,
       ok={"mood": 0.3, "hunger": -0.2, "rel": 0.15}, bad={"mood": -0.2, "rel": -0.1}, resp=["accept", "refuse", "haggle", "ignore_pointedly", "escalate"])
intent("salute", "🫡", [P], [P], ["saluted", "struck a fist to the chest before"], {"base": 0.2, "role_soldier": 2, "trole_soldier": 1.5, "trole_ruler": 2, "sameRealm": 2}, "", p=0.95,
       ok={"rel": 0.05}, bad={}, resp=["accept", "welcome"])
intent("sing", "🎶", [P], [P], ["sang a {song} with", "struck up a {song} for"], {"base": 0.25, "empathy": 0.8, "social": 1, "mood_pos": 1, "place_town": 0.5, "season_2": 0.6}, "empathy", p=0.75,
       ok={"rel": 0.08, "mood": 0.15, "t_mood": 0.12}, bad={"mood": -0.05}, resp=["accept", "welcome", "laugh", "ignore_pointedly"])
intent("dance", "💃", [P], [P], ["danced with", "whirled {target} into a reel"], {"base": 0.1, "social": 1.3, "mood_pos": 1.5, "adult_pair": 0.6, "season_1": 0.8, "season_2": 0.5}, "empathy", p=0.6,
       ok={"rel": 0.12, "mood": 0.2}, bad={"mood": -0.1}, resp=["accept", "welcome", "refuse", "laugh"])
intent("play", "🎈", [P], [P, B], ["played tag with", "played at knights with", "chased about with"], {"base": 0.05, "role_child": 4, "t_child": 2, "mood_pos": 0.6, "weather_snow": 0.8}, "", p=0.9,
       ok={"rel": 0.12, "mood": 0.2, "fatigue": 0.1}, bad={"hurt": 0.02}, resp=["accept", "welcome", "laugh", "cry"])
intent("scold", "☝", [P], [P], ["scolded", "boxed the ears of", "lectured"], {"base": 0.05, "role_elder": 2, "t_child": 2.5, "leadership": 0.8, "mood_neg": 0.8}, "leadership", p=0.8,
       ok={"t_mood": -0.1, "rel": -0.03}, bad={"mood": -0.05}, resp=["submit", "cry", "laugh", "flee", "counter"])
intent("protect", "🛡", [P], [P], ["stepped in front of", "sheltered", "stood guard over"], {"base": 0.02, "danger_near": 3, "courage": 1.5, "empathy": 1.2, "kin": 1.5, "t_child": 1.5, "role_soldier": 1}, "courage", p=0.7, imp=1,
       ok={"rel": 0.3, "t_fear": -0.3, "renown": 1}, bad={"hurt": 0.15}, resp=["accept", "welcome", "cry", "flee"])
intent("spy", "👁", [P], [P], ["spied on", "eavesdropped on", "shadowed"], {"base": 0.02, "atWar": 3, "cunning": 2, "otherRealm": 1, "place_town": 0.5}, "cunning", resist="curiosity", p=0.5,
       ok={"learn": 1}, bad={"rel": -0.3, "hurt": 0.1}, resp=["ignore_pointedly", "suspicious", "escalate", "call_for_help"], tone="tense")
intent("stare", "👀", [P], [P, B, C, D], ["stared at", "could not take eyes off", "gawped at"], {"base": 0.1, "curiosity": 1.5, "otherSpecies": 1.8, "stranger": 0.8, "t_big": 1, "t_creature": 1.2}, "", p=0.9,
       ok={"learn": 1}, bad={}, resp=["ignore_pointedly", "laugh", "suspicious", "escalate", "welcome"])
intent("ask_name", "❔", [P], [P], ["asked the name of", "asked where {target} hailed from"], {"base": 0.25, "curiosity": 1.5, "stranger": 1.5, "otherSpecies": 0.8, "atWar": -2}, "empathy", p=0.8,
       ok={"rel": 0.06, "learn": 1}, bad={"rel": -0.02}, resp=["accept", "welcome", "suspicious", "refuse", "misunderstand"])
intent("step_aside", "↔", [P], [P, B, C], ["stepped aside for", "made way for", "gave a wide berth to"], {"base": 0.4, "fear": 1.2, "t_big": 1, "trole_ruler": 1.5, "trole_soldier": 0.8, "stronger_t": 1, "atWar": 0.8}, "", p=0.95,
       ok={"fear": -0.05}, bad={}, resp=["accept", "ignore_pointedly", "laugh"])
intent("mourn", "🕯", [P], [P], ["mourned the dead with", "wept with"], {"base": 0.02, "grief": 4, "kin": 1.5, "sameFaith": 1, "empathy": 1}, "empathy", p=0.95,
       ok={"rel": 0.2, "mood": 0.1}, bad={}, resp=["accept", "cry", "welcome"])
intent("work_together", "🔨", [P], [P], ["worked alongside", "hauled timber with", "brought in the harvest with"], {"base": 0.5, "role_worker": 2, "trole_worker": 1.5, "sameRealm": 1, "place_fields": 1, "season_2": 0.6}, "leadership", p=0.85,
       ok={"rel": 0.08, "fatigue": 0.15, "hunger": -0.1}, bad={"fatigue": 0.2, "rel": -0.02}, resp=["accept", "welcome", "laugh", "refuse"])

# ---- people with beasts, creatures and dragons ------------------------------------------------------------------------
intent("pet", "🐾", [P], [B], ["petted", "scratched behind the ears of", "stroked the neck of"], {"base": 0.8, "empathy": 1, "animal": 1.8}, "animal", p=0.85,
       ok={"rel": 0.1, "mood": 0.1}, bad={"hurt": 0.03}, resp=["accept", "welcome", "flee", "escalate"])
intent("feed_beast", "🥕", [P], [B, C], ["fed {food} to", "tossed scraps to", "held out a handful of oats to"], {"base": 0.3, "animal": 2, "empathy": 0.8, "t_hunger": 1.5, "t_creature": -0.5}, "animal", p=0.8,
       ok={"rel": 0.15, "t_hunger": -0.4}, bad={"hurt": 0.08}, resp=["accept", "welcome", "suspicious", "flee", "escalate"])
intent("tame", "🪢", [P], [B, C], ["tried to tame", "slipped a halter on", "spoke softly to"], {"base": 0.05, "animal": 3, "courage": 1, "t_wild": 1.5, "role_rider": 1.5}, "animal", resist="courage", p=0.35, imp=1,
       ok={"tamed": 1, "rel": 0.4, "renown": 1}, bad={"hurt": 0.25}, resp=["accept", "flee", "escalate", "suspicious", "submit"])
intent("ride", "🐎", [P], [B], ["mounted", "rode out on", "took {target} for a gallop"], {"base": 0.2, "role_rider": 2.5, "role_soldier": 1, "animal": 1, "rel": 0.6}, "animal", p=0.85,
       ok={"rel": 0.08, "mood": 0.1, "fatigue": 0.05}, bad={"hurt": 0.1}, resp=["accept", "escalate", "flee"])
intent("hunt", "🏹", [P], [B, C], ["hunted", "loosed an arrow at", "set dogs on"], {"base": 0.15, "hunger": 2, "role_hunter": 3, "courage": 0.8, "t_prey": 2, "place_forest": 0.8, "season_3": 0.6, "t_tamed": -5}, "courage", resist="cunning", hostile=True, p=0.45,
       ok={"t_hurt": 0.8, "hunger": -0.6, "gift": 1}, bad={"fatigue": 0.2, "hurt": 0.05}, resp=["flee", "escalate", "freeze", "submit"], tone="violent")
intent("scare_off", "📣", [P], [B, C], ["shouted and waved to scare off", "banged pots to drive off", "threw stones at"], {"base": 0.3, "fear": 1, "courage": 0.8, "t_danger": 1.5, "place_fields": 1}, "courage", resist="courage", p=0.6,
       ok={"t_flee": 1, "fear": -0.2}, bad={"fear": 0.3, "t_mood": -0.2}, resp=["flee", "escalate", "ignore_pointedly", "suspicious"], tone="tense")
intent("flee", "🏃", [P, B, C], ALL, ["fled from", "ran for dear life from", "bolted away from"], {"base": 0.05, "fear": 3, "t_danger": 2.5, "courage": -1.5, "weaker_self": 1.5, "t_dragon": 2}, "", p=0.8,
       ok={"flee": 1, "fear": -0.1}, bad={"flee": 1, "fear": 0.2, "hurt": 0.1}, resp=["ignore_pointedly", "escalate", "laugh", "follow_after"], tone="tense")
intent("hide", "🌿", [P, B], [C, D, P], ["hid from", "ducked into the reeds away from", "pressed flat to the ground at the sight of"], {"base": 0.05, "fear": 2.5, "cunning": 1, "t_danger": 2, "place_forest": 1, "weather_fog": 0.8, "t_dragon": 2}, "cunning", resist="curiosity", p=0.6,
       ok={"fear": -0.2}, bad={"fear": 0.3, "t_found": 1}, resp=["ignore_pointedly", "follow_after", "escalate"], tone="tense")
intent("freeze", "🧊", [P, B], [C, D], ["froze stock-still before", "stood rooted at the sight of"], {"base": 0.02, "fear": 2, "courage": -2, "t_danger": 1.5}, "", p=0.5,
       ok={"fear": 0.1}, bad={"fear": 0.3, "hurt": 0.1}, resp=["ignore_pointedly", "escalate", "suspicious", "laugh"], tone="tense")
intent("pray_to", "🛐", [P], [C, D], ["fell to the knees and prayed before", "made the sign of the faith at", "offered a prayer of awe to"], {"base": 0.05, "piety": 2.5, "t_dragon": 2, "t_legend": 2, "fear": 0.8}, "piety", p=0.7,
       ok={"fear": -0.3, "mood": 0.15, "rel": 0.1}, bad={"fear": 0.2}, resp=["ignore_pointedly", "escalate", "welcome", "suspicious"])
intent("offer", "🍖", [P], [D, C], ["left an offering of {food} for", "staked a goat out for", "laid gifts before"], {"base": 0.03, "piety": 1.5, "fear": 1.5, "t_dragon": 2, "t_hunger": 1.5}, "piety", p=0.7, imp=1,
       ok={"t_hunger": -0.5, "rel": 0.2, "fear": -0.2}, bad={"fear": 0.2}, resp=["accept", "ignore_pointedly", "escalate"])
intent("shoot", "🎯", [P], [C, D], ["loosed arrows at", "hurled spears at", "fired a volley at"], {"base": 0.05, "role_soldier": 2.5, "role_hunter": 1.5, "courage": 1.5, "t_danger": 1.5, "t_hostile": 2, "danger_near": 1.5}, "courage", resist="courage", hostile=True, p=0.35, imp=1,
       ok={"t_hurt": 0.3, "renown": 1}, bad={"t_mood": -0.3}, resp=["escalate", "flee", "ignore_pointedly"], tone="violent")
intent("rally", "📯", [P], [C, D], ["rallied the folk against", "rang the alarm bell at", "called the militia against"], {"base": 0.03, "leadership": 2.5, "role_soldier": 1.5, "role_ruler": 2, "t_danger": 2, "place_town": 1.5}, "leadership", p=0.6, imp=1,
       ok={"t_flee": 1, "renown": 1, "fear": -0.3}, bad={"fear": 0.2}, resp=["flee", "escalate", "ignore_pointedly"], tone="tense")
intent("trap", "🪤", [P], [B, C], ["set a snare for", "dug a pit trap for", "baited a net for"], {"base": 0.05, "cunning": 2, "role_hunter": 2, "t_prey": 1.5, "place_forest": 0.8}, "cunning", resist="cunning", p=0.4,
       ok={"t_captive": 1, "gift": 1}, bad={"fatigue": 0.15}, resp=["ignore_pointedly", "escalate", "flee", "suspicious"])
intent("follow_tracks", "👣", [P], [B, C, D], ["followed the tracks of", "trailed", "read the spoor of"], {"base": 0.08, "curiosity": 1.5, "role_hunter": 2, "courage": 0.8, "place_wild": 0.8, "weather_snow": 1.2}, "curiosity", resist="cunning", p=0.6,
       ok={"learn": 1}, bad={"fatigue": 0.15}, resp=["ignore_pointedly", "escalate", "suspicious", "flee"])
intent("sketch", "✍", [P], [B, C, D], ["sat and sketched", "wrote a description of", "counted the scales of"], {"base": 0.02, "curiosity": 3, "role_mage": 1.5, "t_creature": 1.5, "fear": -1}, "curiosity", p=0.8,
       ok={"learn": 1, "mood": 0.1}, bad={"fear": 0.1}, resp=["ignore_pointedly", "suspicious", "escalate"])

# ---- beasts, creatures and dragons ------------------------------------------------------------------------------------
intent("sniff", "👃", [B, C], ALL, ["sniffed at", "nosed curiously at", "circled and sniffed"], {"base": 1.0, "curiosity": 1.5, "stranger": 1, "fear": -0.5}, "curiosity", p=0.9,
       ok={"rel": 0.03, "learn": 1}, bad={"fear": 0.1}, resp=["accept", "suspicious", "flee", "escalate", "ignore_pointedly", "laugh"])
intent("stalk", "🐾", [C, B], [P, B, C], ["stalked", "crept low after", "padded silently behind"], {"base": 0.15, "predator": 3, "hunger": 2.5, "t_prey": 2, "cunning": 1, "weather_fog": 0.8, "place_forest": 0.6}, "cunning", resist="curiosity", hostile=True, p=0.6,
       ok={"pounce_next": 1}, bad={"t_fear": 0.3, "t_flee": 1}, resp=["ignore_pointedly", "flee", "escalate", "freeze", "call_for_help", "suspicious"], tone="tense")
intent("pounce", "💥", [C, B, D], [P, B, C], ["pounced on", "lunged at", "sprang upon"], {"base": 0.05, "predator": 3, "hunger": 3, "t_prey": 2, "weaker_t": 1.5, "courage": 0.8}, "courage", resist="courage", hostile=True, p=0.5, imp=1,
       ok={"t_hurt": 0.7, "hunger": -0.7}, bad={"hurt": 0.15, "fatigue": 0.2}, resp=["flee", "escalate", "freeze", "submit", "call_for_help"], tone="violent")
intent("menace", "😠", [C, B, D], [P, B, C], ["bared fangs at", "growled at", "reared up hissing at", "beat the ground before"], {"base": 0.3, "t_danger_self": 1.5, "fear": 0.8, "territory": 2, "courage": 0.5, "stranger": 0.8}, "courage", resist="courage", p=0.6,
       ok={"t_fear": 0.4, "t_flee": 1}, bad={"fear": 0.2, "mood": -0.1}, resp=["flee", "escalate", "submit", "freeze", "ignore_pointedly", "counter"], tone="tense")
intent("disdain", "😒", [C, D], ALL, ["looked {target} over and turned away", "snorted at", "deemed {target} beneath notice and moved on"], {"base": 0.5, "stronger_self": 2, "hunger": -1.5, "leadership": 0.8, "t_small": 1}, "", p=0.95,
       ok={"t_fear": 0.1}, bad={}, resp=["ignore_pointedly", "laugh", "stare_back", "flee"])
intent("dominance", "🦌", [B, C], [B, C], ["challenged {target} for dominance", "locked horns with", "squared off against"], {"base": 0.2, "sameSpecies": 2.5, "ambition": 1.5, "courage": 1, "season_1": 1, "territory": 1.5}, "courage", resist="courage", hostile=True, p=0.5,
       ok={"t_flee": 1, "renown": 1, "t_hurt": 0.1, "mood": 0.2}, bad={"hurt": 0.15, "flee": 1}, resp=["counter", "submit", "flee", "escalate"], tone="tense")
intent("groom", "🪮", [B, C], [B, C], ["groomed", "nuzzled", "preened the feathers of"], {"base": 0.4, "sameSpecies": 3, "rel": 1.5, "empathy": 1, "kin": 1}, "", p=0.9,
       ok={"rel": 0.12, "mood": 0.15}, bad={}, resp=["accept", "welcome", "suspicious"])
intent("frolic", "🌀", [B, C], [B, C, P], ["frolicked with", "chased about with", "rolled in the grass with"], {"base": 0.2, "mood_pos": 1.5, "sameSpecies": 1.5, "rel": 1, "season_1": 1, "fatigue": -1.5, "role_young": 1.5}, "", p=0.85,
       ok={"rel": 0.1, "mood": 0.2, "fatigue": 0.1}, bad={"hurt": 0.03}, resp=["accept", "welcome", "flee", "laugh"])
intent("mate", "❤", [B, C], [B, C], ["courted", "danced the mating dance for", "paired with"], {"base": 0.05, "sameSpecies": 5, "opp_sex": 3, "adult_pair": 2, "season_1": 2.5, "rel": 1, "otherSpecies": -9}, "", p=0.6, imp=0,
       ok={"rel": 0.3, "mood": 0.3, "bond": "mates", "young": 1}, bad={"mood": -0.15}, resp=["accept", "refuse", "welcome", "counter"])
intent("share_kill", "🍖", [B, C], [B, C], ["shared a kill with", "let {target} feed at the carcass"], {"base": 0.05, "sameSpecies": 2.5, "rel": 2, "t_hunger": 2, "empathy": 1}, "", p=0.85,
       ok={"rel": 0.2, "t_hunger": -0.5}, bad={"hurt": 0.05}, resp=["accept", "welcome", "escalate"])
intent("steal_food", "🦝", [C, B], [P, B, C], ["stole food from", "made off with the supper of", "raided the stores of"], {"base": 0.08, "hunger": 3, "cunning": 2, "place_town": 0.8, "place_fields": 1, "season_3": 1}, "cunning", resist="curiosity", hostile=True, p=0.55,
       ok={"hunger": -0.5, "t_mood": -0.2}, bad={"hurt": 0.15, "flee": 1}, resp=["escalate", "call_for_help", "laugh", "follow_after", "ignore_pointedly"])
intent("lure", "🎵", [C], [P], ["sang to lure", "beckoned with a strange light", "called in a sweet voice to"], {"base": 0.03, "cunning": 2.5, "predator": 1.5, "t_lonely": 1.5, "weather_fog": 1.5, "place_coast": 1, "place_swamp": 1}, "cunning", resist="piety", hostile=True, p=0.45, imp=1,
       ok={"t_captive": 1, "hunger": -0.4}, bad={"t_fear": 0.3, "t_flee": 1}, resp=["accept", "refuse", "flee", "call_for_help", "escalate"], tone="tense")
intent("guard_lair", "🏰", [C, D, B], ALL, ["warned {target} away from the lair", "stood guard as {target} drew near the den"], {"base": 0.2, "territory": 3, "courage": 1, "near_home": 2}, "courage", resist="courage", p=0.75,
       ok={"t_flee": 1, "t_fear": 0.2}, bad={"hurt": 0.1}, resp=["flee", "escalate", "submit", "ignore_pointedly"], tone="tense")
intent("befriend", "🤝", [B, C], [P], ["padded up to", "followed {target} like a dog", "laid its head in the lap of"], {"base": 0.02, "empathy": 2, "t_animal": 2.5, "rel": 2, "hunger": 0.6, "predator": -1}, "empathy", p=0.6, imp=1,
       ok={"rel": 0.4, "tamed": 1, "together": 1}, bad={"flee": 1}, resp=["welcome", "accept", "flee", "suspicious", "escalate"])
intent("graze_near", "🌾", [B], [B, P], ["grazed beside", "chewed cud near", "wandered alongside"], {"base": 0.8, "sameSpecies": 1.5, "predator": -3, "place_fields": 1, "hunger": 1}, "", p=0.95,
       ok={"rel": 0.04, "hunger": -0.2}, bad={}, resp=["accept", "ignore_pointedly", "welcome"])
intent("swoop", "🦅", [D], [P, B, C], ["swooped low over", "buzzed the rooftops above", "dived at"], {"base": 0.4, "ambition": 1, "t_small": 1, "mood_pos": 0.5, "role_young": 1}, "courage", p=0.8,
       ok={"t_fear": 0.5, "t_flee": 1, "mood": 0.1}, bad={"mood": -0.05}, resp=["flee", "freeze", "pray", "escalate", "hide_from"], tone="tense")
intent("roar", "🐉", [D, C], ALL, ["roared at", "bellowed a challenge at", "shook the hills with a roar at"], {"base": 0.3, "ambition": 1.2, "territory": 1.5, "courage": 0.8}, "courage", p=0.85,
       ok={"t_fear": 0.6, "t_flee": 1}, bad={}, resp=["flee", "freeze", "pray", "escalate", "counter", "submit"], tone="tense")
intent("burn", "🔥", [D], [P, B, C], ["breathed fire on", "scorched", "set the fields of {target} alight"], {"base": 0.02, "hunger": 1.5, "t_hostile": 3, "neg": 2, "ambition": 1, "provoked": 3}, "courage", resist="courage", hostile=True, p=0.6, imp=2,
       ok={"t_hurt": 0.8, "t_flee": 1}, bad={"hurt": 0.1}, resp=["flee", "escalate", "pray", "hide_from", "freeze"], tone="violent")
intent("carry_off", "🦖", [D, C], [B, P], ["snatched up and carried off", "seized in its talons"], {"base": 0.03, "hunger": 3, "t_prey": 2, "t_small": 1.5, "predator": 2}, "courage", resist="courage", hostile=True, p=0.45, imp=2,
       ok={"t_captive": 1, "hunger": -0.8}, bad={"fatigue": 0.2}, resp=["escalate", "call_for_help", "freeze", "flee", "pray"], tone="violent")
intent("inspect", "🔍", [D, C], [P, B], ["landed and looked {target} over", "cocked its great head at", "regarded {target} with an amber eye"], {"base": 0.15, "curiosity": 2.5, "fear": -1, "hunger": -1}, "curiosity", p=0.85,
       ok={"learn": 1, "t_fear": 0.2}, bad={}, resp=["freeze", "pray", "flee", "welcome", "stare_back", "hide_from"])

OUT = {"intents": I}

# ---- manners: how it is done (chosen from traits and mood) ------------------------------------------------------------
OUT["manners"] = [
    {"id": "warmly", "w": {"empathy": 2, "rel": 1.5, "mood_pos": 1}, "mod": 0.06, "tone": ["neutral"]},
    {"id": "warily", "w": {"fear": 2, "stranger": 1, "curiosity": -0.5}, "mod": -0.03},
    {"id": "boldly", "w": {"courage": 2, "ambition": 0.6}, "mod": 0.04},
    {"id": "slyly", "w": {"cunning": 2.5, "empathy": -0.8}, "mod": 0.05},
    {"id": "clumsily", "w": {"base": -1, "fatigue": 2, "role_child": 1.5, "health_low": 1}, "mod": -0.12},
    {"id": "gracefully", "w": {"base": -0.5, "leadership": 1, "cunning": 0.5, "role_noble": 1.5}, "mod": 0.08},
    {"id": "loudly", "w": {"ambition": 1, "courage": 1, "empathy": -0.5, "mood_pos": 0.5}, "mod": 0.0},
    {"id": "quietly", "w": {"fear": 1, "cunning": 0.8, "piety": 0.6, "ambition": -0.8}, "mod": 0.02},
    {"id": "solemnly", "w": {"piety": 2, "mood_neg": 0.6, "grief": 2}, "mod": 0.02},
    {"id": "playfully", "w": {"mood_pos": 2, "role_child": 2, "curiosity": 0.8}, "mod": 0.03},
    {"id": "grudgingly", "w": {"mood_neg": 2, "neg": 1.5, "fatigue": 1}, "mod": -0.05},
    {"id": "eagerly", "w": {"curiosity": 1.2, "ambition": 1, "hunger": 0.8, "greed": 0.8}, "mod": 0.03},
    {"id": "nervously", "w": {"fear": 2.5, "courage": -1.5, "stronger_t": 1}, "mod": -0.06},
    {"id": "proudly", "w": {"ambition": 2, "leadership": 1.2, "role_ruler": 1.5, "empathy": -0.4}, "mod": 0.02},
    {"id": "fiercely", "w": {"courage": 1.5, "neg": 1.5, "hunger": 1, "predator": 1}, "mod": 0.05},
    {"id": "gently", "w": {"empathy": 2.5, "t_child": 1, "animal": 1}, "mod": 0.04},
]
# phrases for each manner, by actor kind
OUT["mannerText"] = {
    "warmly": {"person": ["warmly", "with a broad smile", "kindly"], "beast": ["with a soft whicker", "tail wagging"], "creature": ["with a low purr", "almost tenderly"], "dragon": ["with a rumbling purr"]},
    "warily": {"person": ["warily", "with one hand on a knife", "from a careful distance"], "beast": ["ears flat", "warily"], "creature": ["warily", "hackles half-raised"], "dragon": ["with narrowed eyes"]},
    "boldly": {"person": ["boldly", "without a flicker of fear", "chin up"], "beast": ["boldly"], "creature": ["boldly", "head high"], "dragon": ["with lordly boldness"]},
    "slyly": {"person": ["slyly", "with a crooked smile", "all honeyed words"], "beast": ["slyly"], "creature": ["slyly", "with gleaming eyes"], "dragon": ["with ancient cunning"]},
    "clumsily": {"person": ["clumsily", "tripping over the words", "fumbling"], "beast": ["clumsily", "stumbling"], "creature": ["clumsily"], "dragon": ["with a clumsy, youthful lurch"]},
    "gracefully": {"person": ["gracefully", "with courtly grace", "with easy charm"], "beast": ["gracefully"], "creature": ["with eerie grace"], "dragon": ["in a single graceful sweep"]},
    "loudly": {"person": ["loudly", "for all the street to hear", "in a booming voice"], "beast": ["with a loud bray", "noisily"], "creature": ["with a shriek", "noisily"], "dragon": ["with a thunderous cry"]},
    "quietly": {"person": ["quietly", "in a low voice", "almost in a whisper"], "beast": ["quietly"], "creature": ["without a sound"], "dragon": ["in uncanny silence"]},
    "solemnly": {"person": ["solemnly", "with bowed head", "gravely"], "beast": ["solemnly"], "creature": ["solemnly"], "dragon": ["with old solemnity"]},
    "playfully": {"person": ["playfully", "with a laugh", "half in jest"], "beast": ["playfully", "bucking"], "creature": ["playfully"], "dragon": ["playfully, like a great cat"]},
    "grudgingly": {"person": ["grudgingly", "with ill grace", "sourly"], "beast": ["grudgingly"], "creature": ["grudgingly"], "dragon": ["with ill-tempered smoke"]},
    "eagerly": {"person": ["eagerly", "in a rush", "keenly"], "beast": ["eagerly"], "creature": ["eagerly"], "dragon": ["eagerly"]},
    "nervously": {"person": ["nervously", "with shaking hands", "stammering"], "beast": ["skittishly"], "creature": ["nervously"], "dragon": ["uneasily"]},
    "proudly": {"person": ["proudly", "with a lordly air", "nose high"], "beast": ["proudly"], "creature": ["proudly"], "dragon": ["in all its pride"]},
    "fiercely": {"person": ["fiercely", "teeth gritted", "with a snarl"], "beast": ["fiercely"], "creature": ["fiercely", "with a hunting scream"], "dragon": ["fiercely"]},
    "gently": {"person": ["gently", "softly", "with great care"], "beast": ["gently"], "creature": ["gently"], "dragon": ["with surprising gentleness"]},
}
# ---- responses: what the other does --------------------------------------------------------------------------------------
OUT["responses"] = [
    {"id": "accept", "w": {"base": 1, "rel": 1.5, "empathy": 0.8}, "mod": 0.1, "text": ["went along with it", "agreed", "took it in good part"]},
    {"id": "welcome", "w": {"base": 0.5, "rel": 2, "empathy": 1.5, "social": 1, "mood_pos": 1}, "mod": 0.2, "fx": {"rel": 0.05}, "text": ["was glad of it", "welcomed it", "lit up"]},
    {"id": "refuse", "w": {"base": 0.6, "neg": 1.5, "fear": 0.6, "ambition": 0.5}, "mod": -0.35, "text": ["would have none of it", "refused flatly", "shook a head"]},
    {"id": "ignore_pointedly", "w": {"base": 0.3, "leadership": 1, "ambition": 0.8, "neg": 0.8}, "mod": -0.2, "text": ["noticed, and pointedly looked away", "made a show of not caring", "met it with cold silence"]},
    {"id": "suspicious", "w": {"base": 0.4, "cunning": 1.5, "stranger": 1.2, "fear": 0.8, "atWar": 1.5}, "mod": -0.15, "text": ["eyed it with suspicion", "smelled a trick", "kept a hand on a purse"]},
    {"id": "laugh", "w": {"base": 0.3, "mood_pos": 1.5, "courage": 0.6, "stronger_self": 0.8}, "mod": -0.05, "text": ["laughed", "burst out laughing", "chuckled"]},
    {"id": "haggle", "w": {"base": 0.3, "greed": 2, "cunning": 1}, "mod": -0.05, "fx": {"greed": -0.1}, "text": ["haggled hard", "asked for more", "struck a counter-offer"]},
    {"id": "reciprocate", "w": {"base": 0.2, "empathy": 1.5, "rel": 1.5}, "mod": 0.25, "fx": {"rel": 0.08}, "text": ["returned the favour", "answered in kind", "gave something back"]},
    {"id": "counter", "w": {"base": 0.3, "courage": 1.5, "ambition": 1, "neg": 1}, "mod": -0.2, "fx": {"rel": -0.05}, "text": ["gave as good as was given", "answered in kind", "struck back"]},
    {"id": "escalate", "w": {"base": 0.1, "courage": 1.5, "neg": 2, "empathy": -1, "stronger_self": 1.2, "predator": 1.5, "atWar": 1.5}, "mod": -0.25, "fx": {"rel": -0.15, "fight": 1}, "text": ["went for {actor} in fury", "turned on {actor}", "answered with violence"]},
    {"id": "flee", "w": {"base": 0.1, "fear": 2.5, "courage": -1.5, "weaker_self": 1.5}, "mod": -0.1, "fx": {"flee": 1}, "text": ["fled", "ran", "bolted"]},
    {"id": "freeze", "w": {"base": 0.05, "fear": 2, "courage": -2}, "mod": 0.1, "fx": {"fear": 0.1}, "text": ["froze", "stood stock-still", "could not move"]},
    {"id": "submit", "w": {"base": 0.15, "fear": 1.5, "weaker_self": 2, "ambition": -1}, "mod": 0.2, "fx": {"mood": -0.1}, "text": ["gave way", "bowed to it", "submitted"]},
    {"id": "surrender", "w": {"base": 0.1, "fear": 2, "weaker_self": 2.5, "courage": -1}, "mod": 0.3, "fx": {"mood": -0.2}, "text": ["gave in at once", "handed everything over", "begged for mercy"]},
    {"id": "bargain", "w": {"base": 0.1, "cunning": 2, "greed": 0.8}, "mod": -0.1, "text": ["tried to bargain a way out", "offered half instead"]},
    {"id": "call_for_help", "w": {"base": 0.2, "fear": 1.5, "witnesses": 1, "place_town": 1}, "mod": -0.25, "fx": {"help": 1}, "text": ["shouted for help", "screamed for the watch", "called out to kin nearby"]},
    {"id": "misunderstand", "w": {"base": 0.1, "otherSpecies": 2, "stranger": 1, "curiosity": -0.5}, "mod": -0.2, "text": ["misunderstood completely", "took it quite the wrong way", "could not make out a word"]},
    {"id": "betray", "w": {"base": 0.02, "cunning": 2.5, "empathy": -2, "greed": 1.5}, "mod": -0.4, "fx": {"rel": -0.3, "greed": -0.2}, "text": ["seemed to agree, then played false", "smiled, and cheated {actor}"]},
    {"id": "cry", "w": {"base": 0.05, "empathy": 1.2, "mood_neg": 1.5, "grief": 2, "role_child": 1.5}, "mod": 0.05, "text": ["burst into tears", "wept", "was moved to tears"]},
    {"id": "pray", "w": {"base": 0.05, "piety": 2.5, "fear": 1}, "mod": 0.0, "fx": {"fear": -0.1}, "text": ["prayed aloud", "called on the gods", "clutched a holy charm"]},
    {"id": "hide_from", "w": {"base": 0.05, "fear": 1.5, "cunning": 1.2}, "mod": 0.05, "fx": {"flee": 1}, "text": ["dived for cover", "hid in a doorway", "flattened into the grass"]},
    {"id": "stare_back", "w": {"base": 0.05, "courage": 1.2, "curiosity": 1.2}, "mod": 0.0, "text": ["stared right back", "held its gaze"]},
    {"id": "follow_after", "w": {"base": 0.05, "predator": 2, "curiosity": 1, "courage": 1}, "mod": -0.1, "fx": {"chase": 1}, "text": ["gave chase", "followed close behind"]},
]
# ---- outcome degrees ---------------------------------------------------------------------------------------------------
OUT["outcomes"] = [
    {"id": "disaster", "k": -1.6, "text": {"neutral": ["it went horribly wrong", "it ended in disaster"], "tense": ["it ended very badly for {actor}", "{actor} came off far the worse"], "violent": ["{actor} was badly hurt", "it was {actor} who fell"]}},
    {"id": "failure", "k": -1.0, "text": {"neutral": ["nothing came of it", "it fell flat"], "tense": ["{actor} backed off", "{actor} thought better of it"], "violent": ["{actor} was driven off", "it went against {actor}"]}},
    {"id": "partial", "k": 0.5, "text": {"neutral": ["it half worked", "they made something of it"], "tense": ["neither gave ground", "it ended in a stand-off"], "violent": ["both came away bloodied", "neither could finish it"]}},
    {"id": "success", "k": 1.0, "text": {"neutral": ["it went well", "they parted pleased"], "tense": ["{actor} got the upper hand", "{actor} had the best of it"], "violent": ["{target} was struck down", "{actor} won through"]}},
    {"id": "triumph", "k": 1.6, "text": {"neutral": ["it was the start of something", "both would remember the day"], "tense": ["{actor} won it utterly", "{target} was cowed for good"], "violent": ["{target} was crushed", "{actor} triumphed"]}},
]
# ---- how they noticed each other -----------------------------------------------------------------------------------------
OUT["notice"] = {
    "person": ["spotted {target}", "caught sight of {target}", "heard {target} coming", "looked up and saw {target}", "noticed {target}"],
    "beast": ["caught the scent of {target}", "pricked up its ears at {target}", "raised its head at {target}"],
    "creature": ["scented {target}", "felt {target} through the ground", "fixed its eyes on {target}", "tasted {target} on the wind"],
    "dragon": ["saw {target} from on high", "smelled {target} below", "turned its head towards {target}"],
}
# ---- context phrases -------------------------------------------------------------------------------------------------------
OUT["context"] = {
    "place": {"town": ["in the market", "by the well", "in a narrow lane", "outside the alehouse", "at the town gate"],
              "fields": ["in the fields", "among the furrows", "by the hedgerow", "at the threshing floor"],
              "wild": ["on the open road", "far from any roof", "on a lonely track"],
              "forest": ["under the trees", "in a clearing", "deep in the wood"],
              "mountain": ["on a mountain path", "among the crags", "in the high passes"],
              "coast": ["on the shingle", "by the boats", "at the tideline"],
              "desert": ["among the dunes", "at an oasis", "in the hot sand"],
              "swamp": ["in the reeds", "on the causeway", "among the sedge"],
              "tundra": ["on the frozen moor", "in the snowfields"],
              "river": ["at the ford", "on the riverbank", "by the mill-race"],
              "battlefield": ["amid the battle", "in the press of the fighting", "among the fallen"]},
    "weather": {"clear": ["", "under a clear sky", "in the sunshine"], "rain": ["in the rain", "with rain dripping from every brow"],
                "storm": ["as a storm broke", "with thunder overhead"], "snow": ["in falling snow", "with snow to the knees"],
                "heat": ["in the blazing heat", "in the noon swelter"], "fog": ["in the fog", "out of the mist"]},
    "season": [["on a winter's day", "in the dead of winter"], ["one spring morning", "in the spring"], ["on a summer's day", "in high summer"], ["one autumn evening", "in the autumn"]],
}
OUT["fill"] = {
    "food": ["bread", "smoked fish", "a wedge of cheese", "dried figs", "roast chestnuts", "honeycakes", "a hunk of mutton", "barley porridge", "salt pork", "apples"],
    "goods": ["wool", "salt", "eggs", "a knife", "pots", "furs", "beads", "rope", "a goat", "candles"],
    "gift": ["a carved charm", "a ribbon", "a little knife", "a lucky stone", "a bone comb", "a copper ring", "a handful of flowers", "a clay whistle"],
    "craft": ["knot-tying", "fletching", "letters", "the reckoning of stars", "herb-lore", "the sword-guard", "weaving", "smithing", "fire-making", "tracking"],
    "song": ["work song", "drinking song", "lament", "hymn", "lullaby", "war chant", "love song", "riddle-song"],
}
# ---- solitary acts with the land (§41.3): chosen from needs, place, weather and season ----------------------------------
A = []
def act(id, icon, who, verbs, w, fx):
    A.append(dict(id=id, icon=icon, who=who, verbs=verbs, w=w, fx=fx))
act("forage", "🍄", [P, B], ["foraged for mushrooms", "picked berries", "gathered nuts"], {"base": 0.3, "hunger": 2, "place_forest": 1.5, "season_3": 1.2, "season_0": -2}, {"hunger": -0.3})
act("fish", "🎣", [P], ["fished", "cast a net", "set eel traps"], {"base": 0.2, "hunger": 1.5, "place_coast": 2, "place_river": 2.5}, {"hunger": -0.35, "fatigue": 0.05})
act("chop", "🪓", [P], ["chopped wood", "split kindling", "felled a tree"], {"base": 0.2, "role_worker": 2, "place_forest": 1.5, "season_3": 1, "season_0": 1}, {"fatigue": 0.2})
act("mine", "⛏", [P], ["dug for ore", "quarried stone", "panned a stream for gold"], {"base": 0.1, "role_worker": 1.5, "place_mountain": 2.5, "greed": 1}, {"fatigue": 0.25, "greed": -0.2})
act("till", "🌱", [P], ["tilled the soil", "sowed seed", "weeded the rows", "brought in the sheaves"], {"base": 0.3, "role_worker": 2, "place_fields": 2.5, "season_1": 1.5, "season_2": 1}, {"fatigue": 0.2, "hunger": -0.1})
act("drink", "💧", [P, B, C], ["drank at the stream", "drank deep at a pool", "lapped water from the river"], {"base": 0.2, "place_river": 2, "weather_heat": 2, "place_desert": 1}, {"fatigue": -0.1})
act("shelter", "⛺", [P, B, C], ["took shelter", "huddled out of the weather", "crouched under an overhang"], {"base": -1, "weather_storm": 3.5, "weather_rain": 1.8, "weather_snow": 2.5, "fear": 0.5}, {"fear": -0.1, "fatigue": -0.1})
act("herbs", "🌿", [P], ["gathered herbs", "dug roots for medicine"], {"base": 0.05, "curiosity": 1.2, "role_priest": 1.5, "role_mage": 1.5, "place_forest": 1, "place_swamp": 1.2}, {"learn": 1})
act("rest", "💤", [P, B, C, D], ["rested", "dozed in the sun", "lay down to sleep"], {"base": 0.2, "fatigue": 3, "weather_heat": 0.6}, {"fatigue": -0.5})
act("pray", "🛐", [P], ["prayed at a wayside shrine", "made an offering at the hearth", "chanted the morning prayers"], {"base": 0.1, "piety": 2.5, "fear": 0.8, "grief": 2}, {"fear": -0.2, "mood": 0.1})
act("sing_alone", "🎵", [P], ["sang to no one", "whistled a tune", "hummed while working"], {"base": 0.2, "mood_pos": 1.5, "social": 0.5}, {"mood": 0.1})
act("mend", "🧵", [P], ["mended a net", "sharpened a blade", "patched a cloak", "re-shod a horse"], {"base": 0.2, "role_worker": 1, "role_soldier": 1, "weather_rain": 1}, {"fatigue": 0.05})
act("snow_play", "⛄", [P], ["built a snow-figure", "threw snowballs", "slid on the ice"], {"base": -1, "weather_snow": 3, "role_child": 3, "mood_pos": 1}, {"mood": 0.2})
act("swim", "🏊", [P, B], ["swam in the shallows", "waded across", "bathed in the river"], {"base": -0.5, "weather_heat": 2.5, "place_river": 1.5, "place_coast": 1.5, "season_2": 1}, {"fatigue": -0.1, "mood": 0.1})
act("bask", "☀", [C, D], ["basked on hot rocks", "sunned on a ledge", "lay coiled in the warmth"], {"base": 0.2, "weather_clear": 1.5, "weather_heat": 2, "place_mountain": 1}, {"fatigue": -0.3})
act("dig", "🕳", [C, B], ["dug a burrow", "scraped a wallow", "dug for grubs"], {"base": 0.2, "hunger": 1, "place_wild": 1, "season_0": 1}, {"hunger": -0.2})
act("roost", "🪺", [C, D], ["roosted on a crag", "settled in the treetops", "circled to its nest"], {"base": 0.2, "fatigue": 1.5, "place_mountain": 1.5, "place_forest": 1}, {"fatigue": -0.3})
act("graze", "🌾", [B], ["grazed", "cropped the grass", "browsed the hedges"], {"base": 1, "hunger": 2, "place_fields": 1.5}, {"hunger": -0.4})
act("scavenge", "🦴", [C, B], ["scavenged a carcass", "picked over the midden", "nosed through refuse"], {"base": 0.1, "hunger": 2.5, "place_town": 1, "place_battlefield": 3}, {"hunger": -0.35})
act("howl", "🌙", [C, B], ["howled at the sky", "screeched into the dusk", "called to its kind"], {"base": 0.1, "social": 2, "season_0": 0.8}, {"social": -0.2})
act("hunt_game", "🦌", [C, D, P], ["hunted deer", "ran down a hare", "caught a fat goose"], {"base": 0.1, "hunger": 3, "predator": 2, "role_hunter": 2, "place_forest": 1, "place_wild": 1}, {"hunger": -0.6, "fatigue": 0.2})
act("patrol", "🛡", [P], ["walked the walls", "stood watch", "patrolled the road"], {"base": 0.3, "role_soldier": 3, "atWarAny": 1.5}, {"fatigue": 0.1})
act("study", "📚", [P], ["read by the window", "copied a scroll", "scratched sums in the dirt"], {"base": 0.05, "curiosity": 2, "role_mage": 2.5, "role_priest": 1, "weather_rain": 1}, {"learn": 1})
act("brood", "🌧", [P], ["brooded alone", "sat staring at the water", "walked off a black mood"], {"base": -1, "mood_neg": 3, "grief": 2.5}, {"mood": 0.05})
act("fly", "🌬", [D], ["rode the thermals", "flew a long loop over its lands", "climbed into the clouds"], {"base": 0.8, "weather_clear": 1, "fatigue": -2}, {"fatigue": 0.1})
OUT["acts"] = A

# ---- validation ----------------------------------------------------------------------------------------------------------
RESP = {r["id"] for r in OUT["responses"]}
for i in I:
    for r in i["resp"]:
        assert r in RESP, (i["id"], r)
    assert len(set(x["id"] for x in I)) == len(I)
M = {m["id"] for m in OUT["manners"]}
assert M == set(OUT["mannerText"]), M ^ set(OUT["mannerText"])
here = os.path.dirname(os.path.abspath(__file__))
dst = os.path.join(here, "..", "..", "src", "data", "encounters.json")
json.dump(OUT, open(dst, "w"), indent=0, ensure_ascii=False)
pairs = sum(len(i["resp"]) for i in I)
print(f"{len(I)} intents, {len(OUT['manners'])} manners, {len(OUT['responses'])} responses, {len(A)} solo acts, {pairs} intent-response pairs")
