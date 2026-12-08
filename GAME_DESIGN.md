# ARKLANDIA — World Simulation Design Document (v0.7)

> A 10,000-year living-world history simulator. Volcano-bound dragons, five sapient peoples
> with sub-variants, named families whose traits drive their choices, and fragile knowledge that can be
> found, lost, and found again. You pick how the world begins, place your bet, and watch history unfold.

**v0.7 changes:** the game must be visual, not only text: zoomable unique cities, peoples and characters,
culture-specific architecture that shows what each place knows, visible advancements, and every list in tidy
tabs (§33). New milestone M7v. Everything animated (§33.7); additions A1–A8 approved (§33.6).
**v0.6 changes:** larger god-power catalogue (§2.3), the Divine Ledger for one-click character editing and
champions (§2.5), and the False Idols divinity mode with pantheons, myths and the Heavens (§32).
**v0.5 changes:** title is Arklandia; rare elemental magic (§21); frank, grim chronicle tone (§22); every
recommended fix (§20) and addition (§23–§31) approved and specified.
**v0.3 changes:** reconciled with the video transcript, and added Start Modes (§3), including a founding story
for each race.

---

## 0. Priority rules
1. **Your edits win:** dragons live at volcanoes (no planetary River of Dragons), plus Elves, Dwarves,
   Orcs/Goblinoids, and their sub-variants.
2. **Otherwise the video's rules and quirks apply.** §1 lists every element of the video and where it lives
   in this design.
3. Where I took liberties, the text says so.

---

## 1. Video canon checklist

| Video element | In this design |
|---|---|
| 10,000-year run, year-by-year ticks | §2, §17. 1 tick = 1 year, 10,000 years by default. |
| Starts with **100 shipwrecked humans**, iron tools, and a chest of books | **"The Wreck"** start mode (§3.2), which now exists in a version for each race. |
| Ship destroyed by a **giant seaworm** | Seaworms (§10) rule the open ocean and wreck the founders in Wreck mode. |
| Fleeing a **collapsing empire** (Garin) | **The Lost Homeland** (§3.3): a simulated parent civilisation across the sea that collapses. |
| Homeland **secretly wiped out by plague** | The Homeland's collapse is simulated off-screen and only revealed when someone crosses back. |
| Leader **copies books onto clay tablets** | Knowledge media (§9.3): books decay unless copied. Copying is a character action. |
| **Holy text** (Hearth Book) warning of "burning years" | Founding scripture generated from the founders' memories of dragons (§12.1). Prophecies are real, encoded dragon-cycle data. |
| **Iron runs out by Year 34**; population too small to smelt, so **back to copper** | **Tech maintenance thresholds** (§9.2): every tech needs a minimum population and resources. Founders *start* above their sustainable level. |
| Dragon "river" of 313 dragons every **60 years** | **Replaced** by volcano-local **Burning Flights** (§6.4): each volcano's brood makes a periodic mass flight on a fixed cycle. |
| **Scribe Lucy Bray finds the 60-year pattern** in records, builds a calendar that **saves the town** | **Dragon Calendar discovery** (§6.5). A curious scribe with enough records discovers a volcano's cycle. Calendars allow evacuation and are kept or lost like any knowledge. |
| Town grows to 15k, **civil war splits it**; a potter's descendants found **Ashgrove** near dragon mountains | Faction fracture (§11.1) led by named families. Breakaway factions seek new land, often near volcanoes. |
| **Centuries of failed egg-hatching** at home hearths | Egg theft happens long before anyone knows how to hatch. Eggs die in ordinary hearths (§7.1). |
| **Fay J buries an egg in a forge** in Year 927, and it hatches | **Forge-Hatching is a discovery made by one person** (§7.1), not a tech you research. |
| **Pride** bonds with Fay and then **her descendants for generations** | Bonded dragons are named and long-lived, and they inherit along the bloodline (§7.2). |
| **Gunpowder (Y1156)** used in civil wars first, then against dragons | Tech is used where the AI's needs are. Wars come first because they are more common (§9). |
| **Crossing back to the Old Land** (Y1228): ruins, **recovered lost books**, 98 survivors | Homeland ruins hold **lost book caches** that restore techs, plus a relic population (§3.3). |
| Riders **fly at the head of the migration to steer it** away from their cities | **Flight Leading** (§6.6): riders can take the lead of a Burning Flight and redirect it. |
| **Religious schisms and aerial wars** over control of the river | Faiths split on Flight Leading (§12.1). Factions fight over who controls each volcano's flights (§6.6). |
| **Y1970: first ridden dragon shot down** by firearms | World milestones (§15.2): "first of" events are recorded in the Chronicle. |
| **Y2914 super-eruption**, 6 dark years, plus plague kills **~30%** | Supervolcano events and volcanic winters (§5.3) stack with disease (§12.2). |
| **Printing not until Y4031, steam Y6842, steam lost and rediscovered** | Slow, fragile tech pacing (§9.4). Wars and plagues stall it. Techs can be lost. |
| **Queen Tilda Vain weaponizes an 8,000-year-old calendar**: steers 240 dragons onto enemy cities, kills 63,000 | **Flight Weaponization** (§6.6): with a calendar and riders, a faction can aim a Burning Flight at enemies. |
| **70M humans on 6 continents** by Y10,000 | Balance target (§17), scaled per start mode. |
| **15 founding family lines, all die out**; 17 riders still active | Founding Houses are tracked from Year 1, and their extinction is tracked (§8). |
| **Hopestrand never burned**, grows to 466k | Per-settlement records (§15.3), e.g. "never burned" and peak population. |
| **~21,000 dragons hatched, ~6,000 killed, ~400 alive, all 7 species survive** | Dragon balance targets (§17). |
| **8 traits per character** (courage, cunning, animal affinity…) that **dictate decisions** | Named characters with 8 traits drive actions (§8). |
| Creator's **bet**: humans wipe out dragons within 3,000 years | **The Wager** (§2.2): you place a prediction at the start, and the game scores it. |

---

## 2. Pitch & Player Role

**Core fantasy:** *"Choose how the world begins, make your bet, then watch ten thousand years of families,
discoveries, wars, and dragons turn into history."*

### 2.1 Role: God (decided)
- The world runs by itself: 1 tick = 1 year, speeds from paused to max (≥ 85 years/sec). You are its god.
  *(Amended by §41.1: the default pace is **one day a second**, 365 seconds to a year; the history still steps a
  year at a time, and the faster speeds remain.)*
  You can **watch**, **inspect** anything, read the **Chronicle**, and **intervene** with god powers (§2.3).
- The Chronicle names people ("In Year 927, Fay of House J, aged 20, buried a stolen egg in the coals of her
  uncle's forge…"). Your interventions are recorded as **acts of a god**, and the peoples react to them (§2.4).
- **Seeded and deterministic:** the same seed, settings, and interventions (replayed by year) always give the
  same history.
- **Faction Mode** (playing as one people) is a separate game mode on the same sim (§2.6).

### 2.2 The Wager (new; from the video's bet)
Before the run, pick one or more predictions, each with a confidence level:
- "Dragons will be extinct by Year ___"
- "The first dragon rider appears by Year ___"
- "Species ___ will be the most numerous at Year 10,000"
- "The founding city will / will not be burned"
- "Steam power will appear by Year ___"
- "Race ___ will go extinct"

At the end, the game scores the Wager and shows the Chronicle entries that proved you right or wrong.

**Two leaderboards:** a **Pure Watch** wager (no god powers used) is scored as a prediction. A **Divine Hand**
wager (powers used) becomes a **Prophecy**: you try to make it come true, and it is kept on its own board.
*(Amended by §41.4: with no Favor there is no "power spent"; a Divine Hand wager is simply any wager where powers
were used.)*

### 2.3 God powers (the catalogue)
Powers are grouped by **domain** and come in five **intensity tiers**: Whisper (subtle, cheap) → Blessing/Curse
→ Wonder → Cataclysm → Creation (expensive). Tiers now describe a power's scale only: *(amended by §41.4)* the god is
almighty, so nothing costs Favor and nothing has a cooldown. Every power is a data entry (§30), so mods can add more.

| Domain | Powers (tier in brackets: W, B, Wo, C, Cr) |
|---|---|
| **Mortals** | Inspire (W) · Nudge trait (W) · Dream / vision (W) · Madness (B) · Charisma (B) · Long life or early death (B) · Heal or wound (B) · Fertility or barrenness on a House (B) · **Make Champion** (B, §2.5) · **Make Prophet** (B) · Sanctify a Saint (Wo) · Curse a bloodline (Wo) · Bless a bloodline (Wo) · Possess for a year (Wo) · Resurrect (Wo) · Transform into a beast (Wo) · Kindle or snuff a magic Gift (Wo/B, §21.6) |
| **Peoples & society** | Stir migration (B) · Golden age (B, +growth and research for a generation) · Sow discord (B, breeds civil war) · Unite rivals (B, peace and alliance) · Confound tongues (Wo, forks a culture and its language) · Inspire a Great Work (B) · Raise or topple a ruler (Wo) · Mark a people as chosen (Wo) |
| **Faith** | Plant a prophecy (W) · Send an omen: comet, eclipse, rain of blood, talking beasts (B) · Answer a prayer (B) · Found a cult (Wo) · Trigger a schism (Wo) · Holy relic (Cr) |
| **Knowledge** | Reveal a lost cache or Codex (W) · Spark an invention (B, targets one tech) · Preserve or burn a library (B) · Grant the Dragon Calendar (Wo) · Erase a tech from a people (Wo) |
| **Weather & land** | Rain or drought (B) · Bountiful harvest or blight (B) · Locusts (B) · Storm at sea (B) · Great flood (C) · Earthquake (C) · Meteor (C) · Climate nudge for a century (C) · Raise or sink land, change a biome, carve a river (Cr) |
| **Fire & mountains** | Calm or stir a volcano (B/Wo) · Wake or put to sleep (Wo) · Eruption (C) · Supervolcano dark years (C) · Create a volcano (Cr) |
| **Dragons & beasts** | Calm or enrage a dragon (B) · Hatch or addle an egg (B) · Shift a Burning Flight's path (Wo) · Summon a wanderer (Wo) · Awaken a Legendary (Wo, §28) · Bond a dragon to a chosen rider (Wo) · Rouse or calm the Seaworms (B) · Create a dragon of any species, or a sacred beast (Cr) |
| **Disease & death** | Plague or cure (B/Wo) · Spare a city (B) · Angel of death: kill one, or every firstborn of a House (Wo) · End a plague (Wo) |
| **War** | Bless an army (B) · Fog, rout or panic (B) · Lightning-smite a character, army or dragon (Wo) · Part the sea for a crossing (Wo) |
| **Sight & time** | Watch a character, House or dragon (free) · **Oracle's Glimpse** (Wo): peek 50 years ahead on a hidden copy of the world, possible because the sim is deterministic; acting on it changes the outcome · Rewind (Sandbox only) |
| **Creation** | Place a people (any race and variant, 10–500) · Create a settlement, ruin, relic or Great Work · Create a character from nothing, with chosen traits and role |
| **The Heavens** (False Idol / Mixed modes, §32) | Speak to a god · Empower or diminish a god · Bind a god for a century · Smite a god · Elevate a god as your servant · Merge two gods · Absorb a god's worshippers · Trial of Gods (a public miracle contest) |

**Attribution:** visible acts are credited to *someone*. In True God mode the credit is yours. In False Idol mode
peoples often credit their own gods (§32.6), which makes those gods stronger. Whispers are never attributed.

### 2.4 Divine Favor & belief (makes the god role matter)
> **Removed by §41.4 (user request): the player is an almighty god.** Favor is no longer earned or spent and
> being forgotten no longer limits the god to Whispers. Belief, cults and how faiths judge the god remain: they
> shape history and the chronicle, not what the god may do. The rest of this section is kept for the record.

- Favor is generated by **worship**. Visible miracles (any non-Whisper power seen by a people) can found a
  **cult of the player-god**, or be absorbed into existing faiths as "the Hand". More believers give more
  Favor per year.
- Peoples **interpret** acts: a miracle-saved city becomes devout, and a smitten one may turn **apostate** or
  embrace a dragon cult instead. Faiths can declare you benevolent, wrathful, or false, which affects how much
  Favor you get from them.
- Whispers are almost invisible (little belief, little Favor cost), so you can play a quiet, hidden god or a
  loud, worshipped one.
- If you are forgotten (no believers), you are left with only Whispers.

### 2.5 The Divine Ledger: easy character editing
Editing people must be fast. **Any** entity can be opened in an inspector with action buttons in one click:
character, House, settlement, people, faction, dragon, volcano, god.

- **Find anyone:** a search bar (name, House, title, role), a "Notable people here" list for each settlement, and
  **Raise from the crowd**, which promotes a random or filtered commoner (e.g. "a curious young smith") into a
  notable character you can then shape.
- **Character card:** portrait-style card with traits as sliders, role, House, faith, titles, deeds, family
  tree, and a short life timeline. A row of one-click actions sits at the top: **Make Champion · Make Prophet ·
  Bless · Curse · Heal · Smite · Inspire · Watch**, plus "More powers…" for the rest of the Mortals domain.
- **Champions:**
  - One click marks a character with your **Sigil**. They gain luck on every roll, +courage, +leadership, and
    longer life. They glow on the map, the camera can follow them, and the Chronicle gives them a thread of
    their own.
  - **Quests:** give a champion one from a list, such as slay *a dragon*, unite *a people*, find *a lost
    library*, found *a city*, bond *a dragon*, or convert *a faith*. The quest reweights their choices; it does
    not script them, so they can fail or betray you.
  - The number of champions at once is limited by Favor (3 at the start, up to 12). A champion's death leaves
    a relic and, often, a hero cult.
- **Direct editing (Sandbox):** in Sandbox mode a padlock unlocks every field: traits, age, name, role, House,
  stats of settlements, dragons, and volcanoes. Edits are logged so shared world codes stay reproducible.
- **Undo:** the last 20 god actions can be undone within the same year.
- **Hotkeys:** `C` Champion, `B` bless, `X` curse, `S` smite, `F` follow, `/` search.

### 2.6 Faction Mode (separate mode)
- Choose a start mode and **one people or faction** to lead. You control the decisions its ruler would make
  (expand, war, research focus, hunts, egg thefts, flight leading). The rest of the world is AI, using the
  same character-action system.
- Rulers still die and successions still happen: you play **the dynasty, then whoever replaces it**. If your
  faction collapses, you continue as its largest successor state.
- God powers are disabled (or limited to Whispers in a "Chosen People" variant).
- This is built **after** the god game (milestone M10), on top of the same sim.
- *Built in M10. See the M10 notes in §18 for how policies steer the realm's AI (a liberty).*

---

## 3. Start Modes

A start mode sets the map, which peoples exist, where and how many, their starting tech and knowledge, the
dragon population, and any scripted backstory (such as the Lost Homeland). After Year 1 **no scripts run**:
everything that follows is emergent.

### 3.1 Setup screen
1. Pick a **Start Mode** (below).
2. Toggle which **peoples** exist (each mode has defaults).
3. Set **world size**, **volcano density**, **dragon abundance**, **Seaworm density**, **run length**
   (1k–10k years), and the seed.
4. Place your **Wager**.

### 3.2 THE WRECK (the video's mode, one version per race)
A small founding group from a doomed homeland is wrecked by a seaworm on an unknown shore. They carry
advanced tools they can't sustain, and records they must preserve. Everyone else on the new continent (if
enabled) is native and at an earlier tech level.

Pick the **founding race**. Each has its own homeland, cargo, trap, and opportunity:

| Founders | Count | Homeland & why they fled | Cargo | Early trap | Early hope |
|---|---|---|---|---|---|
| **Humans** (the video) | 100, in 15 families | A collapsing human empire | Iron tools, a chest of books, a holy text | Iron lost within about 35 years (too few to smelt). Books decay. | Fastest growth. A curious scribe can find the dragon calendar. |
| **Dwarves** | 60, in 8 clans | A mountain hold that dug too deep and woke a volcano | Steel tools, rune-tablets (durable, low decay), a sealed **dragon egg** | No mountain at the landing site, and slow growth. One bad raid ends them. | Iron survives longer (smithing culture). The egg plus a forge means a possible **early rider**. |
| **Elves** | 40, in 5 houses | A sundered elven realm, fled after a civil war | A library of 200 books (near-zero decay in elven hands) | Lowest birth rate. Extinction risk from any disaster in the first 300 years. | Never lose knowledge. Founders live 500 years, so the first generation *remembers* the homeland, and can still be alive when it is rediscovered. |
| **Orcs** | 150, in 6 war-bands | A horde broken by dragons, driven to the sea | Iron weapons, trophies, no books | No writing: knowledge passes only orally (high loss). Fractures early. | Explosive growth. High courage, so early dragon-hunting gives scales and bone. |
| **Goblins** | 200, in 10 warrens | Fleeing a collapse underground | Junk-tech: crude black powder, tunnelling picks | Lowest leadership. Constant infighting. | Gunpowder is *partially* known from the start and rediscovered quickly once sulfur is found. |
| **Mixed** | 100 (60 Human, 20 Dwarf, 15 Elf, 5 Orc) | A multi-race port city falling to war | Iron, books, rune-tablets | Ethnic tension within the camp from day one. | Diversity bonus to research. Early hybrids. |

**Natives** (optional per race): the other peoples start as scattered Era I tribes on the founders'
continent and others. Toggle them off for the pure, video-faithful "alone in the world" run.

### 3.3 The Lost Homeland (part of every Wreck)
- The homeland is a **real place on another continent**: a large civilisation simulated cheaply in the
  background (population, techs, and an event roll each year).
- It **collapses within the first ~200 years** (plague, dragons, eruption, or war, rolled and recorded). The
  founders don't know until someone crosses the ocean.
- Its ruins hold **book caches** (lost techs) and **relic survivors** (a small population of the same race,
  often with a diverged culture). Rediscovery is a major Chronicle beat and a big tech jump. That is the
  video's Year 1228 moment.

### 3.4 Other start modes

**Basic / balanced modes**
| Mode | Setup | What it's good for |
|---|---|---|
| **Hundred of Each** | 100 of each enabled race, each placed on its best-fit biome on a *different* region or continent, all Era I | The fairest race-vs-race comparison |
| **Shared Cradle** | 100 of each race on **one** continent, close together | Early contact, hybrids, and wars. The fastest drama. |
| **Isolated Continents** | One race per continent, Seaworms at maximum | Long independent development, then a contact shock in the Age of Exploration |
| **Blank Slate** | No peoples. 1–4 "god seeds" placed by hand during the run | Pure sandbox |

**Fantasy-trope modes** (inspired by common genre setups, not by any specific franchise)
| Mode | Setup | Story it tends to produce |
|---|---|---|
| **The Elder Age** | Ancient elven realms cover the forests at Era III with full libraries. Young humans and dwarves at Era I. Elves have a fertility decline (r × 0.6). | A fading elder race handing knowledge to the young ones (or hoarding it) |
| **Under the Mountain** | Great dwarf holds under every big mountain range at Era III. Dragons abundant. Several holds start next to active volcanoes. | Dwarf–dragon wars. A hold falls and Iron-Slayer exiles wander, the "reclaim the hold" arc. |
| **The Great Horde** | One huge orc/goblin horde on one continent. Fractured human kingdoms and elf enclaves around it. | Horde expansion, frontier hybrids, Orc-Man empires |
| **Age of Dragons** | Dragon abundance ×3, every volcano full, eruptions frequent. Small peoples everywhere. | Survival against dragons, early calendars, cults that worship dragons |
| **Twilight of Dragons** | Few dragons (about 60), most of them elders. Peoples start at Era III with gunpowder in sight. | A race to bond the last dragons vs. the first extinctions |
| **Dragonlords** | One human (or chosen race) empire starts with **3 rider bloodlines** and 5 bonded dragons, surrounded by rivals | The rise and inevitable fall of a dragon-rider empire |
| **The Fall** | One world-spanning multi-race empire at Era III that collapses in Year 1 (plague and civil war). Survivors are scattered across all continents. | Dark ages, lost knowledge, many successor kingdoms rediscovering the past |
| **The Long Night** | Begins with a supervolcano winter (10 years). Everyone at Era II with halved populations. | A brutal early survival filter |

Every mode is a data file (§16), so you can add more modes later without touching code.

---

## 4. World Geography

### 4.1 Map
- **Hex grid**, about 6,000 hexes by default, wrapping east–west. **6 continents** generated from plate seeds,
  each with a climate bias, so all 7 dragon species have homes.
- Ocean depth: shallow / open / abyssal (Seaworm habitat).

### 4.2 Node properties
| Field | Values |
|---|---|
| `biome` | `OCEAN, COAST, PLAINS, FOREST, DEEP_FOREST, HILLS, HIGH_MOUNTAINS, VOLCANIC_CALDERA, TUNDRA, DESERT, SWAMP` |
| `elevation`, `temperature`, `rainfall` | 0–1. Drive biome and dragon climate. |
| `river` | Food, trade, and early-city magnet |
| `underground` | 0–3 depth layers under hills, mountains, and calderas. Dwarf/Goblin holds live here, shielded from surface raids. |
| `resources` | `TIMBER, ARABLE, PASTURE, FISH, COPPER_TIN, IRON, COAL, SULFUR, GOLD_MITHRIL, OBSIDIAN, CLAY` |
| `volcano_id` | Caldera and slope ring |
| `fertility` 0–2, `scorch` 0–1 | Scorch from dragon fire decays over about 20 years. Volcanic ash enriches soil. |

`SULFUR` sits mostly near volcanoes, so gunpowder pulls peoples toward dragons. `CLAY` enables tablets.

### 4.3 Carrying capacity
`K = base[biome] × river × fertility × (1 − scorch) × species_affinity × tech_food_mult`

---

## 5. Volcanoes

### 5.1 Placement & properties
- About **80–120 volcanoes** per world, clustered in chains along plate boundaries. This count is needed to
  reach the video's roughly 400 living dragons with 1–4 adults per volcano. Some continents are fiery, some
  almost safe.
- Fields: `name`, `size_tier` 1–4 (= maximum resident **adult** dragons), `state` (`EXTINCT / DORMANT /
  ACTIVE / ERUPTING`), `heat` (eggs only hatch at ≥ 0.4), `climate_zone`, `hoard`, and its **flight cycle**
  (§6.4).

### 5.2 Eruptions
- Active volcanoes erupt about every 150–400 years. Dormant ones re-awaken about every 500–1,500 years.
- An eruption causes 30–90% losses in the caldera and slope ring, then ash for about 10 years, then +30%
  fertility for about 200 years. Every resident dragon gets a hunger spike.
- A re-awakened volcano becomes a vacancy for wandering dragons.

### 5.3 Supervolcano events (from the video, Y2914)
- About 1 per 3,000 years worldwide (more in Age of Dragons and The Long Night).
- **Dark years: 3–8 years** of global harvest failure (−40–70% food everywhere). Famine drives
  migration, wars, and plague (dense, starving cities are plague-prone).
- The Chronicle names the event, and **scriptures absorb it** ("the Year the Sun Died").

---

## 6. Dragons

### 6.1 Territory
- Hunting radius per adult dragon: young adult 2, adult 3, elder 4 hexes. The volcano only caps how many
  dragons it holds.
- **Dragon pressure** on settlements reduces growth and raises militarisation.

### 6.2 The seven species
| Species | Climate / lair | Breath & style | Notes |
|---|---|---|---|
| **Magma Wyrm** | Tropical calderas | Molten spit; burns crops and timber | Huge glider. Strongest raider, short range. |
| **Frost Drake** | Arctic volcanoes | Freezing breath; kills herds | Raids in winter. |
| **Sun Dragon** | Highest peaks | Radiant fire | At most 1 per continent. Longest-lived and smartest. Easiest to bond with, deadliest to steal from. |
| **Ash Serpent** | Temperate active volcanoes | Choking smoke | Its raids start plague outbreaks. |
| **Storm Drake** | Coastal/island volcanoes | Lightning; sinks ships | Fastest. Raids sea lanes. Enemy of Seaworms. |
| **Dune Dragon** | Desert volcanoes | Scorching wind | Its raids spread desert (biome shift). |
| **Bog Hydra** | Swamp-margin mud calderas | Acid | Regenerates wounds. Hard to kill without fire or gunpowder. |

> The video has 7 species but the transcript doesn't name them. These are my own, and easy to rename.

### 6.3 Lifecycle & hunger
| Stage | Age | Notes |
|---|---|---|
| Egg | Incubates 5–15 yrs | Needs lair heat ≥ 0.4 **or a forge** |
| Hatchling | 0–20 | Theft window |
| Juvenile | 20–80 | Raids herds at radius 1 |
| Young adult | 80–200 | Full raider. Challenges for lairs. |
| Adult | 200–600 | |
| Elder | 600–1,000+ | Named, collects titles |

- **Clutches** are frequent enough to meet the video's numbers (about 21,000 hatched over 10,000 years), but
  **hatchling and juvenile mortality is very high** (about 85% die young from starvation, rivals, and
  lair fights). Only the strong reach adulthood, which keeps the living population around 400.
- **Hunger raids:** each dragon raids its best target every 3–10 years (varies by species).
- **Provocation raids:** settling within 1 hex of the caldera, hunts, egg thefts, a slain kin dragon, or an
  eruption.
- **Danger memory:** a dragon that was badly wounded by a settlement avoids it for about 50 years.

### 6.4 Burning Flights (the volcano-local replacement for the River)
> *Liberty taken:* this keeps the video's best quirk (a predictable, catastrophic, steerable mass flight)
> while honouring your no-river rule. Nothing migrates across the planet. Each volcano has its own flight,
> and its dragons always come home.

- Each volcano (or chain of volcanoes on one ridge, which synchronise) has a **flight cycle period** of
  **40–90 years**, fixed at world generation, with ±1 year of jitter.
- On a Burning Year, **every resident dragon plus all juveniles** fly together along a **flight path**: a
  loop through the volcano's territory, extended by about 50% beyond the normal hunting radius. Everything
  under the path gets scorched. Settlements under the path take raid damage each.
- A chain of 6 volcanoes flying together produces a 20–40 dragon flight. In Age of Dragons mode, flights of
  100+ are possible. That is the local echo of the video's 313-dragon river.
- **Natives remember:** Burning Years inspire scripture ("burning years when the sky fills with fire") long
  before anyone does the maths.

### 6.5 The Dragon Calendar (Lucy Bray's discovery)
- Each settlement's **records** log raid years (only if it has writing, or oral lore with heavy loss).
- Every year, each **scribe-type character** (high curiosity, literate) in a settlement with **≥ 3 recorded
  Burning Years** from one volcano rolls to discover that volcano's cycle. The chance scales with curiosity
  and the number of records.
- **Effect:** the settlement and its faction predict that volcano's flights. Evacuation plus storing food in
  caves or underground cuts losses by 70–90%. This is how the founding city can **"never burn"**.
- A calendar is **knowledge**: it spreads via trade, can be lost in collapses, and is copied or decays like
  books (§9.3). An old calendar can be **thousands of years old** and still work (cycles are fixed). The
  Chronicle tracks its age.

### 6.6 Flight Leading & Weaponization
- **Leading:** a faction with a calendar and **≥ 1 bonded dragon of the same species** (or any rider whose
  leadership plus courage is high enough) can send riders to **fly at the head of a Burning Flight** and bend
  its path, away from its own cities.
- **Contest:** if several factions' riders try to lead one flight, there is an **aerial battle** first.
  Riders die, dragons die, and the winner steers.
- **Weaponization:** a ruler with high ambition, low empathy (via cunning and ambition), and the means may
  instead **aim** the flight at enemy cities. That is the Tilda Vain move: very high casualties, a major
  Chronicle event, and lasting hatred.
- **Religious consequences:** each faith takes a stance on leading (*Sacrilege*, *Duty*, or *Divine Right*).
  Factions split into schisms and holy wars over who controls the flights (§12.1).

### 6.7 Territorial succession & wanderers
- When an alpha dies, residents and nearby wanderers fight for the lair. Losers are displaced and wander up
  to about 30 hexes looking for a vacant or dormant volcano with the right climate, raiding along the way.
- With nowhere to go, a dragon makes a **non-volcanic lair** (no eggs, no flight).

### 6.8 Hunting economy
- Hunter outposts sit at the edge of a hunting radius (needs Ballista or Dragonbane Craft).
- **Yields:** Dragon Scale (armour), Dragon Bone (siege, prestige), Dragon Blood (Elf/Dark Elf lore,
  alchemy), and Hoards.
- **Risk:** retaliation raids, succession fights that spread displaced dragons, and anger at the next Burning
  Flight (it targets the hunters' settlements first).
- **Survival floor (to match the video):** remote and harsh lairs, Sun Dragon intelligence, hidden clutches,
  and elder toughness make extinction possible but rare, especially for whole species.

---

## 7. Dragon Riders

### 7.1 Discovering forge-hatching (Fay J's moment)
- **Egg theft starts early.** Any faction with high courage or cunning near a volcano steals eggs
  (prestige, curiosity, cults).
- Stolen eggs **die** in hearths, homes, and temples. Each failed attempt is logged and adds to a
  **"failed attempts"** counter, which drives later discovery.
- Each year a character who has a stolen egg **and** access to a **forge** (Iron Working or better, or a
  smith family) rolls to try the forge, with a chance based on curiosity, animal_affinity, and how many
  failures the culture remembers. Success founds a **Rider Bloodline** named after the character's house.
  The discovery then **spreads as knowledge**, and can be lost.
- **Race twists:** Deep/Forge Dwarves try forges first, so they discover it fastest. Dark Elves can bond
  hatchlings stolen from **lair heat** without a forge (a riskier bond). Orcs can't sustain forge heat
  without Iron, so they discover it late.

### 7.2 Bonding & bloodlines
- A hatched dragon bonds with its hatcher, becomes rideable after about 15 years, and gets a **name**.
- When the rider dies, the dragon **re-bonds with a descendant**: the chance is the descendant's
  animal_affinity, and the bond can pass through many generations (one dragon can serve 10+ riders). If no
  heir bonds, the dragon goes **feral** and flies to a volcano, often raiding its former house first.
- **Captive breeding:** bonded pairs breed at 10% of the wild rate, and need a Great Forge or lair access.
  Most bloodlines rest on 1–3 dragons and are fragile.
- **Rider wars:** succession crises with dragon houses kill riders and dragons fast.
- **Riders cross oceans:** dragons ignore Seaworms, so riders are often the first back to the Homeland
  (§3.3).
- **Anti-rider milestone:** the first ridden dragon shot down by firearms is a tracked world first.

---

## 8. Characters, Families & Lineages (from the video)

### 8.1 Who is simulated individually
Simulating every person isn't feasible for 70M people, so:
- **Notable characters** are fully simulated: founders, house heads and heirs, rulers, riders, scribes,
  smiths, generals, priests, inventors. Target about 2,000–6,000 alive at once.
- **Everyone else** lives in PopulationGroups (§9.1), with trait **averages** that notable characters
  are born from.

### 8.2 The 8 traits
Every character has 8 traits in [0,1]. Each is inherited as the average of the parents plus mutation, nudged by
the population average.
| Trait | Drives |
|---|---|
| **Courage** (video) | Egg thefts, hunts, holding a city during raids, army morale |
| **Cunning** (video) | Egg-theft success, schemes, espionage, Flight Weaponization |
| **Animal Affinity** (video) | Bonding, re-bonding, cavalry, herding |
| **Curiosity** | Discoveries (calendar, forge-hatching, inventions), exploration voyages |
| **Ambition** | Civil wars, breakaways, conquest |
| **Leadership** | Faction cohesion, founding settlements, winning succession |
| **Piety** | Copying holy texts, founding faiths and schisms, zealotry |
| **Empathy** | Mercy, alliances, accepting refugees and mixed cities. Low empathy plus high ambition makes tyrants. |

> The video says 8 traits and names 3. The other 5 are my picks, chosen so each feeds a real decision.

### 8.3 Decisions & discoveries
- Each year a character can take **one action** from a weighted menu, filtered by role and circumstances:
  copy books, study records, attempt a discovery, steal an egg, try a forge, hunt, rebel, found a
  settlement, lead a voyage, marry for alliance, lead a flight. **Traits are the weights.**
- **Discoveries come from people:** most techs and all calendar and forge-hatching discoveries are rolled by
  specific characters, so the Chronicle can say "Lucy Bray", not "Hopestrand researched Calendars".

### 8.4 Houses
- Each family is a **House** with a name, a founder, a member tree, its seat, and its deeds.
- **Founding Houses** (the starting families) are specially tracked: when they die out, and how long each one
  lasted. That is the video's ending stat.
- Marriage links houses (alliances, inheritance). Rider bloodlines are Houses with dragons.

---

## 9. Peoples, Populations & Knowledge

### 9.1 Population model
```
growth = r × count × (1 − node_pop / K_species) × food × (1 − dragon_pressure × fear) × health
```
PopulationGroup = (species, variant, culture, settlement, layer, count, trait averages).

### 9.2 Tech maintenance (the Year 34 iron collapse)
Each tech has a **maintenance requirement**: a minimum population in the connected trade network, plus
resources. Below it for **10 years**, the tech is **lost** (it reverts to the previous level), even if the
knowledge is in a book. **The book lets you get it back fast** once population recovers.
Examples: Iron Working needs 2,000 people + IRON + TIMBER. Gunpowder needs 20,000 + SULFUR. Steam needs
250,000 + COAL + IRON.

### 9.3 Knowledge media & preservation
Knowledge (techs, calendars, scripture, histories) lives in **records** at settlements:
| Medium | Decay/year | Needs |
|---|---|---|
| Oral lore | 2% (and garbles calendars) | Nothing |
| Clay tablets | 0.2% | CLAY, a scribe |
| Rune-stone (Dwarf) | 0.05% | Masonry |
| Scrolls/books | 1% unless recopied | Writing + parchment/paper |
| Printed books | 0.1%, with many copies | Printing |
| Elven library | ~0% | Elven librarians alive |

- **Copying** (a character action) resets decay and can move records to a better medium. Burning,
  sacking, and abandonment destroy records. **Lost book caches** stay in ruins until found.
- **Rediscovery** of something lost is faster than first discovery (×5 when a record exists, ×2 if only
  legends mention it).

### 9.4 Tech tree & pacing (slowed to match the video)
| Era | Techs | Human first-appearance target (Wreck mode) |
|---|---|---|
| I. Copper | Agriculture, Husbandry, Copper, Masonry, Fishing, Clay Tablets, Oral Lore | Start / regained |
| II. Bronze & Iron | Bronze, Writing, Sailing, Riding, **Iron Working**, Deep Mining, Fungus Farming | Iron regained ~Y200–600 |
| III. Steel & Lore | Master Smithing, Ballista, Dragonbane Craft, Ocean Hulls, Libraries, Coinage, Siege Engines | ~Y600–1,500 |
| IV. Powder & Print | **Gunpowder** (~Y1,000–2,000), Cannon, Firearms, Navigation, Harpoon Guns, Dragon-Scale Plate, **Printing** (~Y3,000–5,000), Universities | |
| V. Steam | **Steam Engine** (~Y5,000–8,000, may be lost), Rail, Ironclads, Rifled Guns, Industrial Smelting, Great Forge | |
| VI. Lightning (optional, §27) | Electricity, Telegraph, Electric Light, Dynamo Works, Arc Cannon, Airship | ~Y7,500+ if enabled |

Forge-hatching and Dragon Calendars are **discoveries** (§6.5, §7.1), not tree techs.

**Race research profiles:** Mountain Dwarves are about 1,000–2,000 years ahead on the metal, powder, and
steam lines. Goblins get early ramshackle gunpowder (10% misfire). Elves are fast on Writing, Libraries, and
Printing and **never lose** them. Humans are best at **adopting** others' tech (+50% diffusion). Orcs are
slow to write but fast on war tech.

**What stalls tech:** wars, plagues, dark years, and dragon burnings. They kill characters (the inventors)
and records. This is what makes the video's ~6,800-year wait for steam emerge naturally.

### 9.5 Species table
| Species | r | Lifespan | Gen | Best biomes | Plague resist |
|---|---|---|---|---|---|
| Human | 0.022 | 60–80 | 25 | All open biomes | Low |
| Elf | 0.004 | 400–700 | 120 | Forest, deep forest, coast | Very high |
| Dwarf | 0.009 | 200–300 | 70 | Mountains, hills, underground | Medium |
| Orc | 0.028 | 40–55 | 16 | Harsh biomes | Medium |
| Goblin | 0.035 | 30–45 | 12 | Swamp, caverns, underground | Medium |

Humans adapt best (no biome penalty, best diffusion). Orcs and Goblins breed fastest.

### 9.6 Sub-variants (drift after N generations in qualifying conditions)
- **Half-Elves (v1):** a hybrid like Orc-Men. They spawn after ≥ 80 cumulative years of calm Human–Elf contact.
  r = 0.010, lifespan 150–250, high empathy and leadership drift, +diplomacy. Often envoys, translators, and
  founders of mixed cities. Neither parent culture fully accepts them, so they carry a tension penalty in
  strongly single-race cities.
- **Elves:** High Elf (forest/coast with a library; lore never lost, diplomacy), Wood Elf (deep forest;
  guerrilla, refuses industry), Dark Elf (caldera or underground; cunning, beast-taming without a forge,
  raiding), Sea Elf (coast and sea trade; **Seaworm-immune ships**, early ocean trade).
- **Dwarves:** Mountain (holds, early metal/powder/steam), Hill (surface trade, food), Deep/Forge
  (beneath active volcanoes; heat-resistant, obsidian and scale armour, the best forge-hatchers, constant
  war with dragons), Iron-Slayer exiles (spawned when a hold falls; mercenaries who try to retake it).
- **Orcs/Goblinoids:** Orc (shock, expansion, fracture), Goblin (tunnels, ramshackle powder), **Orc-Man**
  (hybrid; builds empires instead of fracturing), **Hobgoblin/War-Orc** (caste shift at high leadership plus
  Iron; disciplined), **Ogre-Kin** (rare mountain variant; living siege engines, wrestle juvenile dragons).
- **Humans:** no physical variants. **Cultural divergence** instead: isolated for >300 years produces a
  new culture with its own name pool, architecture, faith, and doctrine (horse archers, pike-and-shot,
  navies…). The same rule applies to all races, scaled by generation length.
- **Orc-Man hybrids:** spawn after ≥ 50 cumulative years of calm Human–Orc contact. War pauses the counter.

### 9.7 Multi-race settlements
Several PopulationGroups per settlement. **Tension** depends on empathy, faith, ruling group, and food.
High tension leads to emigration, pogroms, or breakaway revolts. Mixed cities get a research and trade bonus.

---

## 10. Seaworms & the Ocean
- Each open-ocean hex has a `seaworm_density`. Crossings roll for ship loss. **This is what wrecks the
  founders** and keeps continents apart for centuries.
- Loss is reduced by Ocean Hulls, Navigation, Harpoon Guns, and Ironclads. Sea Elves are immune. **Dragon
  riders fly over the danger.**
- **Age of Exploration** = the first regular ocean crossings (video: about Y1228 with riders and explorers).
- Late-game Seaworm hunting gives Worm Oil and lowers density. Storm Drakes and Seaworms fight.

---

## 11. Factions, War & Diplomacy

### 11.1 Factions
- A polity of settlements, ruled by a House. Governments: Camp → Chiefdom → Kingdom → Empire / Republic /
  Hold-Council / Horde / Theocracy.
- **Civil war and fracture:** driven by size, distance, tension, succession crises, ambitious House heads,
  and faith schisms. Breakaway factions found new cities (the Ashgrove pattern).

### 11.2 Diplomacy
- Relations −1..+1 come from borders, trade, faith, a species prejudice matrix, and grudges (Dwarf grudges
  never decay). A **shared dragon threat** unites neighbours. **Flight Weaponization** creates hatred that
  lasts for centuries.

### 11.3 Combat
`strength = soldiers × tech × armour(scale stock) × doctrine_vs_terrain × morale(courage) × variant × riders`
Underground holds get ×3 defence unless the attacker tunnels (Goblins) or has Cannon. **Aerial battles**
between riders are resolved before ground battles. Firearms and cannon can bring down riders.

---

## 12. Faith, Disease, Migration, Trade

### 12.1 Faith
- Each founding group carries a **scripture** generated from its history. In Wreck modes it includes
  garbled dragon-cycle warnings (the Hearth Book's "burning years").
- Faiths take a **dragon stance** (Worship / Slay / Indifferent) and a **Flight-Leading stance**
  (Sacrilege / Duty / Divine Right). They spread by trade and piety, and **schism** on major events
  (first rider, first weaponized flight, supervolcano).

### 12.2 Disease
Plagues start in dense, poor, or starving cities, spread along trade, and are scaled by species resistance.
They can be **secret** to the player's focus (the Homeland's plague is only revealed on rediscovery).
Combined with dark years, plague can kill about 30% of a species.

### 12.3 Migration & trade
Overcrowding, famine, dragons, and war send migrants to the best reachable node. Trade routes carry wealth,
tech, faith, records, and disease.

---

## 13. Tick order (1 year)
1. Climate, volcano states, eruptions, dark years
2. Dragon ageing, breeding, incubation, mortality
3. **Burning Flights** (with leading and contests), hunger and provocation raids, succession, wanderers
4. Population growth, character births, deaths, and marriages
5. Character actions (copy, study, steal, forge, hunt, rebel, voyage, lead…)
6. Discoveries, research, diffusion, **maintenance checks and tech loss**, record decay
7. Variant drift, hybrids, cultural divergence
8. Migration, colonisation, ocean crossings
9. Economy and trade
10. Diplomacy, wars, sieges, aerial battles
11. Faction fracture, succession
12. Disease and faith spread, schisms
13. Homeland background sim (Wreck modes)
14. Climate drift (every 10 yrs), ruins decay, name drift (every generation), Great Works construction
15. Magic: gifted births, awakenings, teaching, mage actions (§21)
15b. Gods (False Idol / Mixed): belief update, religious evolution, god actions in their domains, Heavens events, myth-making (§32)
16. Chronicle, Legends scoring, achievements, milestones, stats, music state

---

## 14. Presentation (clean & detailed)

### 14.1 Visual direction
- **Clean:** flat, crisp vector shapes, a restrained palette, no texture noise, readable at every zoom.
  **Detailed:** layered information that appears as you zoom in.
- **Terrain:** hex cells rendered as a smooth **continuous landscape** (blended biome colours with soft
  hillshade from elevation), not visible hex tiles. A hex outline appears only on hover or selection.
  Coastlines get a thin ink line and a shallow-water halo. Rivers are smooth tapered splines.
- **Zoom levels (LOD):**
  1. **World:** continents, political colour washes, volcano glows, major cities as dots.
  2. **Region:** settlement icons (by race architecture), roads, trade routes, dragon territory rings,
     flight paths, army markers.
  3. **Local:** settlement detail (buildings that grow with population, walls, forges, libraries,
     underground hold cut-away view), named characters' seats, individual dragons.
- **Living details:** volcano heat glow and smoke, animated Burning Flights (a swarm along the path with
  scorch left behind), dragons circling lairs, ships, Seaworm wakes, seasons on tundra and forest, ash
  layers after eruptions, ruins that stay visible for centuries.
- **Icon language:** one consistent icon set (settlements per race and era, dragons per species, techs,
  god powers), monochrome line icons with colour coding only where it carries meaning.
- **UI:** dark, minimal panels with a clear sans-serif for data and a serif for the Chronicle and character
  names (a "history book" feel). Colour-blind-safe palettes for every map mode.

### 14.2 Screens & panels
- **Map** modes: biome, political, species, culture, faith, tech era, dragon territory and **flight paths**
  (countdown to each volcano's next Burning Year), knowledge (where records are), **belief in you**.
- **Timeline** with speed controls, pause-on-event filters, and a **history scrubber** (snapshots every
  100 years, so you can rewind).
- **Inspectors:** node, settlement, faction, **House (family tree)**, **character (traits and deeds)**,
  dragon (riders over time, kills, lineage), volcano.
- **God bar:** power palette, Divine Favor meter, targeting overlays.
- **Chronicle:** a named-entity history log with importance levels and era summaries. Exportable.
- **Follow mode:** pin a House, dragon, or city, and the camera and feed follow it across centuries.
- **End-of-run report** (§15.3), the video's finale as a screen.

---

## 15. Records & Milestones

### 15.1 Tracked statistics
Population by species and variant over time. Dragons alive, hatched, and killed (and by whom). Techs
gained, lost, and regained. Riders active. Houses alive. Wars. Plague deaths.

### 15.2 World firsts
First city to reach 10k/100k. First calendar. First egg theft. First forge-hatching. First rider. First ocean
crossing. Homeland rediscovered. First gunpowder. First dragon slain by gun. **First ridden dragon shot
down.** First weaponized flight. Printing. Steam. Each species' last dragon.

### 15.3 End-of-run report
Population by species. Founding Houses and when each died out. Riders active. Dragons hatched, killed, and
alive by species. The founding city's fate ("never burned", peak population). Deadliest events. Longest
dynasty. **Wager results.**

---

## 16. Data model (TypeScript-flavoured)
```ts
type Species = "HUMAN" | "ELF" | "DWARF" | "ORC" | "GOBLIN";
type Traits = { courage; cunning; animal_affinity; curiosity; ambition; leadership; piety; empathy: number };

interface Character { id; name; houseId; species; variant; cultureId; born; died?: number;
  sex; parents: [number, number] | null; spouse?: number; traits: Traits;
  role: "RULER"|"HEIR"|"SCRIBE"|"SMITH"|"RIDER"|"PRIEST"|"GENERAL"|"EXPLORER"|"COMMONER";
  settlementId; dragonId?: number; deeds: number[] /* chronicle ids */ }

interface House { id; name; founderId; isFounding: boolean; seat; members: number[];
  isBloodline: boolean; extinctYear?: number }

interface PopulationGroup { id; species; variant; cultureId; settlementId; layer: 0|1|2|3;
  count; traitMean: Traits; variantExposure: Record<string, number>; hybridContact: Record<number, number> }

interface Record_ { id; kind: "TECH"|"CALENDAR"|"SCRIPTURE"|"HISTORY"; subject: string;
  medium: "ORAL"|"CLAY"|"RUNE"|"SCROLL"|"PRINT"|"ELVEN"; integrity: number; settlementId; createdYear }

interface Volcano { id; name; nodeId; sizeTier: 1|2|3|4; state; heat; climate;
  residents: number[]; eggs: Egg[]; hoard; flight: { period; nextYear; path: number[]; chainId? } }

interface Dragon { id; name?; species; age; sex; hp; hunger; volcanoId: number | null;
  bond?: { houseId; riderId; ridersHistory: number[] }; dangerMemory: Record<number, number>;
  kills; titles: string[]; parents: [number, number] | null }

interface Mage { characterId; element: Element; rank: 1|2|3|4|5; kind: "GIFTED"|"LEARNED";
  awakenedYear; known: boolean; status: "HIDDEN"|"FREE"|"SERVING"|"ENSLAVED"|"HUNTED"; teacherId?: number }
type Element = "FIRE"|"FROST"|"STORM"|"WIND"|"EARTH"|"WATER"|"LIGHT"|"ASH"|"LIFE";

interface Ruin { id; nodeId; fromSettlementId; fellYear; cause; caches: number[] /* record ids */;
  relics: number[]; greatWorks: number[]; buried: number /* 0..1, rises over time */ }
interface GreatWork { id; type; name; settlementId; builtYear; ruinedYear?: number; effects }

interface StartMode { id; name; description; mapOverrides; peoples: PeopleSpawn[];
  dragons: { abundance; elderShare }; homeland?: HomelandSpec; scriptedYear1?: Event[] }
```
Start modes, species, variants, techs, dragon species, and event text templates are **data files (JSON)**, so
everything can be tuned and added without code changes.

---

## 17. Balance targets (Wreck – Humans, 10,000 years, default world)
Matching the video:
- Humans reach **~50–100M** across all 6 continents.
- **All founding Houses extinct** by Y10,000 (most by Y5,000).
- **~10–25 active riders** at the end. 1–5 rider "golden ages" over the run.
- Dragons: **~15–30k hatched, ~4–8k killed by peoples, ~300–500 alive, all 7 species surviving in ≥ 70%
  of seeds.**
- Iron lost within the first 100 years in ≥ 80% of seeds. Calendar discovered by about Y100–400.
  Forge-hatching about Y500–1,500. Gunpowder about Y1,000–2,000. Homeland rediscovered about Y800–1,800.
  Printing about Y3,000–5,000. Steam about Y5,000–8,000, and lost at least once in ≥ 30% of seeds.
- At least one supervolcano dark age, and at least one weaponized flight, in ≥ 50% of seeds.
- The founding city is never burned in roughly 20–40% of seeds (rare and special, as in the video).

**Other modes:** each start mode gets its own target sheet (e.g. Hundred of Each: no race extinct before
Y1,000 in ≥ 90% of seeds; Twilight of Dragons: dragons extinct in 30–60% of seeds).
A **headless batch runner** plays 100 seeds per mode and reports against these sheets.

**Performance:** a full 10,000-year run in **≤ 2 minutes** at max speed in the browser (≥ 85 years/sec).

---

## 18. Build plan
**Platform (decided): TypeScript + WebGL (PixiJS v8)**, packaged as a **desktop app via Tauri** and also
playable in the browser.
- WebGL with a custom terrain shader gives the clean, crisp, zoomable 2D look in §14 at 60 fps. That is
  the same quality ceiling as Godot or Unity for a 2D map game.
- The **sim core** runs in a Web Worker (the UI never stutters) and headless in Node for the 100-seed batch
  tuner. If profiling shows it is needed, hot loops move to Rust → WASM.
- I can build, run, screenshot, and test all of it from this environment. That matters more for final
  quality than a theoretical engine advantage.

| Milestone | Contents |
|---|---|
| M1 World | Seeded hex map, continents, biomes, rivers, resources, volcanoes and flight paths, rendering |
| M2 Wreck | Wreck – Humans mode: population, settlements, Houses and characters, records, tech maintenance and loss |
| M3 Dragons | Lifecycle, raids, Burning Flights, Dragon Calendar, succession and wanderers |
| M4 Civilisation | Factions, fracture, war, diplomacy, tech tree and diffusion, Homeland background sim |
| M5 Riders | Egg theft, forge-hatching discovery, bloodlines, flight leading and weaponization, aerial battles |
| M6 Peoples | Elves, Dwarves, Orcs, Goblins, variants, hybrids, cultures, faith, disease, Seaworms |
| M7 Modes | Every start mode, the setup screen, the Wager |
| **M7v Visual world** | §33: zoom to city and street level; procedural, culture-unique architecture that shows known techs; portraits and figures for characters, peoples and dragons; heraldry; **the animation engine: the whole world animated, every action and reaction (§33.7)**; visible advancements; the tabbed Codex UI; culture-view maps (A3); accessibility basics (A7) |
| M8 Story | Chronicle, firsts, end-of-run report, inspectors, graphs, follow mode, event scenes (A2), time-lapse atlas (A1), family tree (A4), story threads (A5) |
| M7b World-over-time | Climate drift, ruins & archaeology, Great Works, name drift, mounts, legendary dragons |
| M7c Magic | Gifted births, elements, mage actions, teaching and codices, faith stances on magic |
| M8b God | God powers catalogue, Divine Favor, belief, Divine Ledger (champions, quests, editing), Prophecy scoring, history scrubber |
| M8c Pantheons | False Idol and Mixed modes: religious evolution, pantheon styles, gods as characters, myths from history, the Heavens view |
| M8d Sagas | Saga Mode (§34): follow chosen stories, Decisive Moments that wait for the god before they resolve, nudges and odds, the Saga panel and timeline; built on A5 story threads and played out with A2 event scenes |
| M8e–h Living world (§35) | Duels and the duel scene, god wars and spillover, afterlives; the design system and anatomy catalog; arms catalog; mythical creatures and the Bestiary; 10 animation variants per event |
| M9 Tune | Batch runner, balance passes per mode |
| M9b Polish | Legends page and wiki export (A6), full accessibility (A7), achievements, adaptive music, save/load/share codes, mod folder, tutorial |
| M10 Faction Mode | Player-controlled faction on the same sim |

M2–M3 alone already reproduce the heart of the video.

**Progress:** M1 World ✅ (seeded 6-continent hex world, biomes, rivers, resources, 80–120 volcanoes in ridges with Burning Flight cycles, smooth clean map with 6 map modes, inspector). M2 Wreck ✅ (sim core in a Web Worker at ~1,000 years/s; Wreck – Humans start; logistic settlement growth & colonisation; Houses with cadet branches and commoner-raised families; notables scaled to population (F7); records on decaying media; tech maintenance, salvaged tools and loss with reasons; realms & towns on the map; time controls; Chronicle panel; settlement/character/House/realm inspectors). Tuning note: without dragons (M3) and fracture (M4) early tech runs ahead of §17 (gunpowder ~Y750); re-tune after M4 with the batch runner. M3 Dragons ✅ (seeded lairs; eggs, density-dependent breeding and young mortality; dispersal, lair challenges, wanderers and non-volcanic lairs; hunger/provocation/vengeance raids with species traits; danger memory and grudges; Burning Flights with scorch, F8 burning and witness records; scribes deriving Dragon Calendars that spread and can be wrong after F9 eruption resets; eruptions, ash and fertility; supervolcano dark years; legendary elders; survival floor; colonists avoid dragon country; volcano/dragon inspectors and animated flights). Balance note: with no people the dragon population holds at ~350–400 (≈3.5 hatched/yr); with people it declines slowly as kills mount (≈0.4/yr by Y1500). Final dragon–human balance is tuned in M9. M4 Civilisation ✅ (land/sea contact; tech diffusion with the human adoption bonus; relations with border friction, kinship, species prejudice and shared dragon threat; wars declared by hawkish rulers, generals, sieges, sacks and massacres, exhaustion and peace, conquest; fracture into breakaway realms and civil wars, plus the single-city exodus that founds a new city near the dragon mountains; succession crises; ocean voyages with Seaworm losses; the Homeland rediscovered by sea or land with book caches and relic survivors; plague outbreaks that spread between towns; realm inspector with wars and neighbours). Seed 1 pacing: first calendar Y177, gunpowder Y978–1091, Homeland Y1200, ~600k people by Y3000. M5 Riders ✅ (egg theft as a bold character action with deaths and dragon grudges; stolen eggs dying in hearths and adding to each culture's remembered failures; forge-hatching discovered by a person once enough failures are remembered, founding a rider bloodline and spreading as a codex; bonding, named dragons, re-bonding with descendants by animal affinity, feral dragons that turn on their old home; captive breeding (Great Forge helps); riders in war: aerial battles, burning raids, surrenders, firearms bringing riders down; Flight Leading with contests in the sky and Flight Weaponization by ambitious, cruel rulers; riders cross oceans to the Homeland). Seeds: first forge-hatching Y420–1900, flight led soon after. M6 Peoples ✅ (native Era I tribes of every other people, each people on its own homeland continent plus sometimes a lone tribe on the founders' shore; Half-Elves and Orc-Men born of calm contact (80 / 50 years, paused by war or strife) and able to marry into notable Houses; all §9.6 sub-variants drifting from exposure × generation length, with data-driven effects (growth, war, plague, research lines, Seaworm immunity, forge-hatching, beast-taming, refusal of industry); Iron-Slayer exiles from fallen holds who swear to retake them; migration between friendly towns that builds mixed cities; §9.7 tension from minority share, empathy, hunger and foreign rule, ending in emigration, pogroms or breakaway revolts, with the mixed-city research bonus; cultural divergence after 300 years × (generation/25) apart, forking speech, archetype, doctrine and church; faiths with dragon and Flight-Leading stances, founding scriptures, native faiths, conversion along friendly contacts, holy cities and holy wars, and schisms on the first riders, the first steered or weaponized flight and the dark years; per-group plague resistance and goblin lethality (F5); Seaworm loss by local density, Sea Elf immunity and Seaworm hunting with harpoon guns; faith and culture inspectors, peoples in town and realm inspectors, and a *Colour realms by Realm / Faith / People* switch with its key).

**M6 implementation notes (liberties, revisit in M9):**
- **F1 founder vigor** applies to every people, as written, but the boosted growth rate is capped at about 6.6%/yr (so ×3 for Humans, Elves and Dwarves, ×2.4 for Orcs, ×1.9 for Goblins). Uncapped, native orc and goblin tribes filled whole continents before the founders' second generation.
- **Orc and Goblin biome affinities** were lowered on open land (coast, plains, forest) to match §9.5's "harsh biomes" and "swamp, caverns, underground". Humans keep the best open-land affinity.
- **Only the founders' descendants rediscover the Homeland** (§3.3). Other peoples who reach its ruins just settle there. The Homeland's relic survivors keep a drifted daughter of the founders' culture.
- **Weaponized flights are a ruler's choice, not a routine.** Each willing ruler rolls for it (more often under a *Divine Right* faith), and a realm that has done it waits 40–120 years. Repeats rank by death toll instead of always being importance 5.
- **Faith stances in play:** *Slay* faiths defend towns better against dragons, *Worship* faiths worse; *Sacrilege* forbids Flight Leading; *Divine Right* lowers the bar for weaponization. Faiths spread only along peaceful contacts and mostly among kin.
- **Tech losses** are reported once per realm per year. A breakaway only carries the arts it can maintain; the rest live on in its records.
- **Bug fixed:** ocean voyages never sailed in M4–M5 because ports were looked for in land-only catchments. Seaworm loss now uses each port's local Seaworm density.
- Balance on seed 1: by Y1200 Humans are ~50–140k on 2–4 continents, beside larger Orc and Goblin peoples; Elves stay small (1–5k) and Dwarves 3–30k. Race balance per mode is tuned in M9.

M7 Modes ✅ (all 13 start modes in `src/data/modes.json` on one spawn engine: placements best / own continent / shared cradle / forest / mountain / near a volcano / everywhere, one realm or many, era techs with salvaged tool stocks, libraries holding their era and half of the next, noble Houses, rider bloodlines with bonded dragons, mixed peoples, and per-people birth-rate multipliers; mode hooks for filled and restless volcanoes, the last sixty dragons, the Long Night's supervolcano and the Fall's plague; world size Small / Standard / Large shared by the sim and the renderer; the setup screen with mode cards, founders, peoples, world dials, run length, chronicle tone, divinity, seed and the Wager builder; share links that encode the whole setup; the Wager scored from the Chronicle every ten years with proof links, Pure Watch / Divine Hand; extinction events for peoples and dragons; the dwarves' sealed egg and the goblins' half-known powder).

**M7 implementation notes (liberties, revisit in M9):**
- **A8 race balance (first pass):** a per-people **density** dial (carrying capacity per hex) is now the main
  balance lever: Orcs ×0.6, Goblins ×0.4, Dwarves ×1.4, Elves ×1.2, with the Elf birth rate raised from 0.4% to
  0.7%/yr. Seeds 1–3 at Y1000, Hundred of Each: Humans 45–125k, Orcs 11–107k, Goblins 8–63k, Dwarves 4–56k, Elves
  4–15k. Elves stay the rarest people, by design.
- **Starting peoples avoid Burning Flight paths and volcano slopes** (except *near a volcano* placements). Before
  this, dwarves were often placed under a flight path in the mountains and burned out within a century.
- The sealed dwarf egg keeps for about 25 years before it dies like any stolen egg. With iron forges and the hold's
  memory of ten failed eggs, an early rider happens in a minority of Dwarf Wrecks.
- Mode-specific chronicle intros are importance 4–5 and name the mode.

- **A8 check at Y3000** (seeds 1–3): Humans 220–760k lead everywhere. Dwarves and Elves swing hugely by seed (Dwarves
  0–850k, Elves 3–260k). Pure Orcs dwindle to 1–24k in every mode while Orc-Men reach 16–158k: orcs are absorbed
  through mixing rather than killed off. That fits the setting, but the M9 tuning pass should keep a pure-orc
  core alive more often.

M7v progress (phases 1–4 ✅):
1. **Animation engine** (`src/render/fx.ts`, recipes in `src/data/animations.json`): every Chronicle event type has a
   data-driven recipe (fire, smoke, cracks, glyphs, fleeing, cheering, mourning, kneeling, rioting crowds, ships,
   dragons, siege clashes, lava, ash, miasma, shockwaves). The ambient world is animated too: hearth and industrial
   smoke, volcano smoke, sparks and glow, dragons circling their lairs, ships and caravans, sea glints, clouds with
   shadows, plague miasma and dark-year ash. Detail adapts to sim speed and zoom (see §33.7). Burning Flights fly
   along their real paths.
2. **Architecture kits** (`src/render/architecture.ts`, `src/data/architecture.json`): each culture rolls a kit
   (roof, colours, trims, towers, ornaments, plan, walls) from its people, and a daughter culture mutates its
   parent's kit. Six era material sets run from thatch to steel and electric light. Map town icons are drawn from
   the kit, cached by look.
3. **Portraits and heraldry** (`src/render/portrait.ts`, `src/render/heraldry.ts`): faces are drawn from kin,
   people, variant, age, role, mood and scars. Arms come from a seed and the people's favourite charges, and rider
   bloodlines bear a dragon. They appear in the inspectors and people lists.
4. **City view** (`src/render/cityView.ts`, `src/render/structures.ts`, §33.1 level 3): enter a town by
   double-clicking it, by wheeling in past the closest map zoom, or with the *Enter* button in the settlement
   inspector. Esc, *◂ Map* or zooming back out returns to the map. The layout is stable per town.
   - **The town:** ground in the town's biome, with hills, trees, fields and pastures, and a shore with a harbour
     if coastal. Roads lead to a plaza with a temple in the faith's colour, a seat with the realm's banner, and the
     realm's arms. Houses follow the culture's kit and grow with the population; recently burned ones are scorched.
   - **Arts:** a building for every art the realm knows, and a cold ruin for every art it lost.
   - **People and dragons:** walkers in proportion to the town's peoples, and up to eight notables with name labels
     (click one to open their inspector). Bonded dragons perch in a ring about the seat and take off to circle the
     town.
   - **Animation:** livestock, boats, banners, forge glow, smoke, a day and night cycle with lit windows,
     dark-year ash and plague miasma.
   - **Live reactions** while you watch: raids and burnings bring fire, flight and swooping dragons; successions
     bring cheering crowds; holy events, kneeling; plague and loss, mourning. A new art rises on scaffolding with a
     glint and a toast; a lost art smokes and goes cold.

5. **Codex** (`src/ui/codex.ts`, `src/sim/codex.ts`, §33.5): the left sidebar has twelve tabs: Chronicle, World,
   Realms, Towns, Peoples (and cultures), Faiths, Houses, Figures, Dragons (and volcanoes), Knowledge, Magic and
   Heavens.
   - **Lists:** each list is built in the worker, searchable, filterable (living, gone or all) and sortable
     (largest, oldest, A–Z). Rows show portraits, coats of arms or swatches and open the matching inspector.
     Figures can be filtered to rulers, riders, the gifted or founders.
   - **World:** headline numbers, a stacked graph of each people over time, realms, dragons and riders over time,
     and the list of firsts.
   - **Knowledge:** every art with how many realms practise or have lost it and when it was first learned, plus a
     **tech tree per realm** by era: practised, being studied (with progress), within reach, lost, out of reach.
   - **Magic** lists the gifted. **Heavens** waits for the gods (M8).
   - **Search and navigation:** global search in the top bar covers realms, towns, figures, Houses, faiths, cultures,
     dragons and volcanoes. Inspectors gain **back and forward history** (Alt+← / Alt+→), breadcrumbs, and
     **sub-tabs** (Overview, People, Knowledge, History, Relations).
   - **Era map mode** (*Colour realms by Era*, in a colour-blind-safe sequence) and toasts for epochal discoveries.
     Arrow keys move between Codex tabs.

6. **A3 "As they see it"** (`src/sim/knownWorld.ts`): any culture's inspector offers *See the world as they do*.
   - **What they know:** what the culture's people can reach on foot (3 hexes, +2 with horses, +4 with rail) and by
     sea (1 with fishing, 4 with sailing, 9 with ocean hulls, 16 with navigation), with the shores they land on.
     Add the lands round the capitals of realms they truly deal with (strong friendship or enmity, or war) and the
     paths of the Burning Flights whose calendars they keep. Enclosed pockets are filled in.
   - **How it looks:** everything else is blank paper, and the edge of the known world is inked. Each people draws
     on its own materials: sepia vellum (Humans), leaf-green silk (Elves), slate and rune-ink (Dwarves), hide
     (Orcs), greasy scraps (Goblins).
   - **Names:** foreign towns carry the culture's own names for them; close kin keep the real ones. The view updates
     as their world grows; Esc or ✕ returns to the true map.
   - **Typical shares:** about 5–15% of the world at Y350, and 20–95% by Y1400 depending on ships and contacts.
   - **Liberty:** the names are invented per culture now; §26 name drift will later evolve them.
   **A7 basics** (`src/ui/settings.ts`, saved in the browser):
   - interface size (85–150%; the whole UI scales, not the map);
   - colour-blind-safe map colours (a blue–orange, lightness-separated biome set, and Okabe-Ito colours for peoples);
   - reduce motion (defaults to the system setting; thins particles and slows ambient motion);
   - day and night in towns;
   - per-category animation toggles (ambient, war, dragons, disasters, society, discoveries, faith, sea);
   - arrow keys between Codex tabs and visible focus rings.

M7v ✅ (all six phases).

M7b World-over-time ✅:
- **Climate (§23)** `systems/climate.ts`, `data/climate.json`: a global temperature anomaly wandering toward a new
  target every half-cycle (cycles of 2,000–4,000 years, ±0.05), volcanic-winter dips, biomes re-read every 50 years
  (tundra, desert and forest shift; dragon-made deserts are slow to green), the sea rising over low coasts (towns
  without a Sea Wall within 2 hexes drown and become ruins) and falling to open **land bridges** one ring at a time,
  volcano climates shifting so misfit dragons breed at 30% and slowly leave for lairs that suit them. Named ages
  ("the Great Cold", "the Warm Age") in the Chronicle and status bar; a climate graph in the Codex World tab; the
  map redraws (throttled to every 4 s); ambient snow over tundra and peaks and heat shimmer over deserts that thicken
  with the climate; a world-wide snow or heat burst when an age begins.
- **Ruins (§24)**: every fallen town leaves a ruin (what it knew, its records, its Great Works); ruins sink, records rot
  (slowly under a Great Library), and curious, mining or resettling neighbours dig them up for records and lost-art
  hints. Ruins layer on the map, ruins in the Codex and inspectors.
- **Great Works (§25)**: nine data-driven works begun by rulers from their dominant motive, built over decades from the
  realm's labour, finished by later dynasties or abandoned, with effect hooks (Dragon-Gate, Forge-Temple, Hold-Deeps,
  Skyward Watch, Great Library, Colossus, Great Canal, Ossuary, Sea Wall vs. flooding). Drawn as landmarks in towns and
  the city view, with scaffolding while unfinished.
- **Name drift (§26)**: 15 data-driven sound changes; one fires about every 16 generations per living culture (Elves
  5× slower, Half-Elves 2×; isolation speeds it), shifting town, realm, House and culture names, with name histories.
- **Mounts (§29)** `systems/mounts.ts`, `data/mounts.json`: horses, war-wolves, great elk, cave lizards, mountain rams
  and (in ice ages) mammoths, tamed by realms with the right people, tech and wild herds; a culture's mount passes to
  every realm it founds; mounts add field strength and colonising reach, raise animal affinity over the generations,
  and die out when their country is lost. Shown in realm inspectors and the Firsts.
- **Legendary personalities (§28)** `systems/elders.ts`: Territorial elders fight rivals within 8 hexes and claim their
  mountains; Curious elders sometimes only circle a town, and late in life may accept a bold, beast-wise rider; Greedy
  elders carry off town wealth to their hoards, which draw treasure-hunters (some come home rich and earn a grudge).
  Wrathful and Patient were already in M3.
- Animation recipes for every new event.

Liberties taken in M7b (noted here per §0):
- Ruins are rare in practice (~10 falls per 2,500 years) because towns rarely fall outright; revisit in M9 tuning.
- Great Works costs were doubled and the start chance lowered (0.012 × drive) to give ~20–40 works per 3,000 years.
- Name drift fires about once per 16 generations (§26 said "a small chance each generation").
- The sea moves one ring of coast per 50-year re-reading, so floods and bridges are local, not continental.
- Mammoths may be tamed by any people living mostly on tundra during an ice age ("frost-climate cultures").

M7c Magic ✅ (`systems/magic.ts`, `data/magic.json`):
- Gifted births at 1 in 500,000 (births ≈ 3% of people a year), any people, never inherited; the gift shows itself at
  6–16 and the child becomes a notable with a new House. Element uniform from the nine; rank rolled 1–5 (cap +1).
- Faith **magic stances** (Revere / Regulate / Burn), decided by each faith the first time it must judge a gift and
  weighted by its dragon stance; awakening fates (revered, claimed, sold, hidden, flees, drowned) by stance and family
  traits. Hidden gifts can be found out (burned where magic is burned). Shown in the faith inspector.
- Ranks grow with time and curiosity; after 20+ years of study a curious, willing mage may write a **Codex** (a
  record: copied within the realm, translated to friendly neighbours, lost in ruins, dug up again). Long-lived
  peoples codify far more often.
- **Schools:** a town with a readable Codex trains learned mages (rank ≤ 3) from the 1-in-2,000 apt each decade,
  ×2 with a willing gifted teacher, ×5 with the new **Academy of Magic** Great Work; learned mages age out; now and
  then one becomes a notable. **Mage-kings:** a rank 4+ ambitious mage in a capital may seize the realm (Magocracy).
- Effects: war (Fire, Storm, Light, Ash), calming raids by the mage's dragon kin, Frost against fire, Water/Life
  harvests, Light against the dark years, Life against plague, Earth for works and finding ruins, Fire hatching eggs
  without a forge, Wind/Water against the Seaworms.
- UI: character, town and faith inspectors; Codex Magic tab with **Mages** and **Schools & Codices**; a mage tower
  with an element orb and rising motes in the city view, mage notables tinted by element; animations for every
  magic event.

Liberties taken in M7c:
- A realm's seat of learning (its Academy town, else its capital) draws apt students from half the realm, other towns
  only from their own people; without this no school forms in the small towns of the early eras.
- Mage actions (§21.3) are folded into passive effects plus mage-kings; dragon-hunting, sects and revenge wait for M8.
- §21.6 god powers (Kindle / Snuff a Gift, Reveal a Codex) come with the God powers in M8.

M8 phase 1, God powers ✅ (`sim/god.ts`, `data/powers.json`, `ui/powers.ts`):
- **Divine Favor** starts at 150 (unlimited in Sandbox) and grows by 1 + (believers × belief) / 5,000 a year, capped at
  3,000. Tiers cost Whisper 5 · Blessing 25 · Wonder 80 · Cataclysm 200 · Creation 400. Belief in each faith decays
  slowly; faiths judge the god benevolent, capricious, wrathful or false from the good and ill acts they saw (a feared or
  doubted god earns less). With no
  belief left the god is **forgotten** and has only Whispers.
- **64 powers** across the §2.3 domains, each a data entry (id, tier, target, parameter, good/ill, seen/unseen,
  hotkey). Visible acts are witnessed: belief rises in the faiths that saw them, and the first may found **the Cult of
  the Hand**. Every act enters the Chronicle as a divine act (✦ seen, ✧ unseen) with its own animation.
- **Replay:** every act is recorded with its year and replayed at the start of that year, each with its own seeded
  random stream, so the same seed and the same acts always give the same history (verified by hash).
- **Divine Ledger:** every inspector (person, House, town, realm, dragon, volcano, faith, place) ends in a Ledger card
  with its acts; persons get **Make Champion · Make Prophet · Bless · Curse · Heal · Smite · Inspire · Send a dream ·
  Watch** and "More powers…"; parameters (trait, element, people, omen, role, quest) are chosen beside the button.
- **Champions** (3 to 12 by income) glow on the map; quests (slay a dragon, unite the people, find a lost library,
  found a city, bond a dragon, convert a faith) raise the matching trait and reweight their choices; they can fail.
  A dead champion leaves a relic and a hero cult.
- **Powers menu** in the top bar: Favor meter with tier marks, income, believers and how each faith sees you,
  champions, and the whole catalogue by domain; world and place powers (climate, meteor, Seaworms, place a people)
  cast from there with tile targeting.
- **Undo** (the last 20 acts within the same year, from snapshots) and the **Oracle's Glimpse**: a hidden copy of
  the world runs fifty years ahead and shows what would happen.
- **Hotkeys:** `I` inspire, `C` champion, `B` bless, `X` curse, `S` smite on the open person; `F` watch; `Z` undo;
  `/` search.

Liberties taken in M8 phase 1:
- Possess, Transform into a beast, Part the sea, Create a volcano, Raise or sink land, Holy relic, Create a dragon,
  Shift a Flight's path and Summon a wanderer are not yet in; the Heavens powers come with §32 (M8 phase 2).
- Sandbox direct editing (the padlock) and Rewind wait for saves (M9).
- Watch follows the person's home town on the map rather than a separate camera.
- `I` was added as a hotkey for Inspire.

M8 phase 2, False Idols and the Heavens ✅ (`systems/pantheons.ts`, `data/pantheons.json`, `sim/heavensView.ts`,
`ui/heavensPanel.ts`):
- In the False Idols and Mixed modes every living culture starts with **spirits** of what matters most to it, then
  honours its **founder** as an ancestor god (60 years), worships **nature gods** (stage 3) and forms a **pantheon** in one
  of 14 data-driven styles chosen by people and lived experience (stage 4); after 200 years a pious ruler who can
  write may **reform** it: monotheism (the One; other gods become saints or demons), henotheism, dualism (the Twin
  Flames), a mystery cult or philosophy. The One is brittle: a great disaster can bring the old gods back.
- **Domains come from history:** every chronicle event adds experience to its people's domains (fire, dragons, the
  sea, the harvest, war, death, the forge, records, the Gift, sky and law, roads and luck, the hearth), weighted by
  racial flavour (Dwarves' forge, Orcs' war, Goblins' luck). New gods are born when a people lives through something
  none of its gods answers for, as children of a divine marriage in a pantheon.
- **Belief** = worshippers (faith followers × ruler piety, less what Mixed peoples give the player) shared by domain,
  with tiers Notion · Spirit · Minor · Major · Great · Supreme; gods forgotten for 150 years fade; empty heavens fall
  to ruin. Daughter cultures keep their parents' gods under drifting cognate names.
- **Gods act** in their domain where believed (data-driven acts: calming volcanoes, harvests, blessing armies,
  plague on enemies, sparks of invention, kindled gifts…), credited by name in the Chronicle. Great gods father
  **demigods** and walk as **avatars**; ambitious gods overthrow their rulers in **Succession Wars**; Adoptive Empires
  take in conquered gods (syncretism) and deify rulers; the Sun's Debt pays for the flights in sacrifices; the
  Celestial Court's Mandate of Heaven breeds unrest after disasters; legendary dragons become gods for
  dragon-worshipping peoples; a dead champion of the player may rise as a god (**Apotheosis**).
- **Stances toward the player:** servants share Favor, appeasers send offerings, deniers make their peoples forget
  the player faster, seekers trade knowledge, tricksters steal Favor, rivals curse the player's champions and claim
  miracles more often, and a Supreme usurper starts the **War in Heaven** (Favor income halved, comets and omens)
  until it falls. **Misattribution:** a visible act may be claimed by a false god (60% in False Idols, 30% Mixed).
- **Myths:** every decade or so a 120–1,500-year-old great event becomes a myth with an invented title, inflated
  numbers and a god behind it; each god's card shows its myths beside what really happened.
- **Heavens powers:** Speak, Empower (or wake a faded god), Diminish, Bind for a century, Elevate as servant, Merge,
  Trial of Gods, Smite a god, Absorb its worshippers; they sit on every god's Divine Ledger.
- **UI:** god cards (sigil, form, belief, stance, relations, demigods, myths, history), gods on faith cards, the Codex
  Heavens tab (Gods · Pantheons · Myths), and **the Heavens view** (`H`): an animated sky with the Throne Beyond, one
  floating land per pantheon drawn in its style and sized by belief, ruined heavens greyed, gods as glowing sigils
  sized by tier with family and rivalry lines, servants drifting up and usurpers walled in, lightning in a War in
  Heaven. Animations for every Heavens event.

Liberties taken in M8 phase 2:
- Gods' names drift only when a daughter culture splits off (cognates), not with every sound change.
- Holy wars over how to read the player (§32.6) and songlines on the map (Dreaming) are not yet in; heroes rise to
  godhood only through Apotheosis and deified rulers; ruined heavens are revived only by Empower.
- Heavens power tiers were chosen here: Speak W, Empower/Diminish B, Bind/Elevate/Merge/Trial Wo, Smite/Absorb C.

**M8 phase 3a (done): Saga Mode (§34).**
- **Decisive Moments** in the sim (`moments.ts`, `data/moments.json`): sieges (fall · hold), raids on a capital, a
  great town or by a named adult or legendary dragon (slain · driven off · town burns · feeds), every egg theft
  (stolen · caught), succession crises when an ambitious rival contests a new ruler (heir · usurper), and a
  champion's quest turning point (done · fail). Each is opened in its year with sides, stakes and odds, and resolves
  at the start of the next step after the god's acts; its roll comes from its own stream (seed + key). Every Moment
  waits whether watched or not, so holding without nudging changes nothing, and nudged worlds replay exactly (tested).
- **Nudges:** 10 powers (`Moments` domain, target "moment", param = side): 8 unseen Whispers and 2 seen Blessings,
  each tied to the kinds it fits. A nudge is a recorded act; it is told in the Chronicle only when its Moment
  resolves and only if its side won (prefixed to the outcome, marked ✦/✧); a seen sign that came true is witnessed.
- **Other gods' hands** (False Idols, Mixed): a god of each side's pantheon with a fitting domain may tip the odds
  (shown on the card); rival or usurper gods work against the Hand's champions.
- **Sagas** live in the worker beside the world (following never changes history): a person, House, realm, dragon,
  war, or a rivalry of two. Champions are followed automatically. Each has a colour, stakes, its last event, a
  timeline, its past Moments, and how often time stops for it (Decisive only · Every turning point · Everything ·
  Never). **Stories worth watching** (A5, first pass): champions, contested thrones, sieges that end realms, the
  bloodiest war, a legend of the skies and the town it has not forgiven, gifted children, would-be usurpers, the
  greatest realm, the oldest crown, and realms that keep going to war.
- **UI:** 📜 Sagas panel (`G`) with Saga Mode settings (on/off, stop for every great Moment, auto-unfold timer),
  Follow / Rivalry buttons in the inspector, Focus (the camera follows the saga), flashes and toasts when a saga
  moves on; the **Moment card** with the scene, odds bar, other gods' hands, nudges per side with the odds they would
  give, links to the people and places for greater powers, Let it unfold / Resolve all / Glimpse, and the outcome.

Liberties taken in M8 phase 3a:
- Hands are capped at ×12 on one side's odds (log-odds shift 2.5): a nudge tips, it never scripts.
- Every siege now resolves at the turn of the year (a one-year delay); raids by unnamed or young dragons on small
  towns still resolve at once. A town has at least a 5% chance to drive off a raiding dragon in a Moment.
- Duels, plague arrival, witch trials and War-in-Heaven battles are not Moments yet; the per-saga map banner and the
  1 year/s slow-down are left for A2 scenes.

**M8e (done): duels, wars of the gods, afterlives (§35.5, §35.6, §35.8).**
- **Duels** (`systems/duels.ts`) are Decisive Moments: generals meeting before a siege (the winner's side gets a
  hand on the siege), trial by combat for some contested thrones (the loser dies; the winner rules), and heroes
  walking out against legendary dragons during a raid (a slain dragon ends the raid; a slain hero tips it). Odds
  come from courage, cunning, leadership, age, champion status, arms (§35.2, a placeholder until M8f) and belief
  in a glorious death. Renowned duels are importance 4. About one duel a decade in a grown world.
- **Duel scene** (`ui/duelScene.ts`): watched duels (followed in a saga, held for the god or nudged) play a full
  scene: the two fighters (portraits on figures, or a rearing dragon), health bars, blows paced by the odds,
  sparks, the hands laid on it, the fall of the loser and the Chronicle's line. Skip button; short in reduced motion.
- **Wars of the gods** (`systems/godWars.ts`, False Idols and Mixed): every decade, gods of tier 2+ of pantheons
  whose realms touch may go to war (cause: their peoples' war, a holy place, worshippers, an old hymn). Battles in
  the Heavens are Moments by might (belief × tier); the winner's peoples get 15 years of momentum (a hand on their
  sieges and duels), the loser's land gets omens. The quarrel spills down: relations between the two faiths'
  realms sour and holy wars break out. A war ends at three battles' lead or after 40 years; the victor gains
  belief and the loser's temples empty. The Heavens view draws lightning between warring gods.
- **Afterlives** (`data/afterlives.json`, `systems/afterlife.ts`): 12 afterlives (Hall of the Brave, Weighing of
  Hearts, Turning Wheel, Grey House, Land of the Fathers, Long Sleep in Stone, Return to the Trees, Halls under
  the Sea, the Dragon's Fire, Road of Stars, Nothing at All, the Palm of the Hand for the Cult of the Hand), chosen
  per faith from its people, pantheon style, gods' domains and dragon stance (daughter faiths mostly keep their
  mother's). Each notable's death sends them to the honored or the others by the faith's rule (battle, piety,
  kindness, kin, craft, courage, deeds). Effects: realm military (×0.98–1.08), duel skill, and the famous dead
  returning as ghosts, saints, the reborn, ancestors, revenants or stars; the god of death or ancestors gains belief
  from its dead. Faith cards show the afterlife, its dead and its most famous souls.

Liberties taken in M8e:
- Only notables are counted as souls (not every commoner). Arms add a small era bonus to duels until M8f.
- Feud duels between rival Houses and duels against mythical creatures wait for M8g.

**M8f (done): the living design system and arms (§35.1, §35.2).**
- `data/anatomy.json` + `design.ts`: 10 body plans and 15 slots. Each slot has 10–20 tagged shape families × size (5) ×
  detail (8) × material (10) × mark (7), so **28,000–56,000 designs per slot**. The coherence solver (`designFor`)
  weights families by the subject's tags (species, god domains, mood, biome, sacred animal). It rules out parts made
  for another kind of body, keeps mortals mortal (only parts of their own people, or plain human ones; ears instead
  of horns; natural colours; rare scars or paint) and keeps dragons draconic. A child inherits 60% of a parent's parts.
- `looks.ts` maps the sim to subjects:
  - **Gods:** human → biped; animal-headed → biped plus the sacred animal's head parts; beast → the animal's plan
    (bird → avian, snake → serpent, whale → aquatic, moth → insectile, others four-legged); dragon → drake;
    elemental → amorphous or colossal; abstract → many-limbed or amorphous. A dragon made god looks like its dragon.
  - **People** take after the parent of their sex, up to 3 generations. **Dragons** take after their mothers.
- `render/creature.ts` draws any design as a figure. God and dragon cards show it with a "Look" line; figure cards
  show Look and Arms; the duel scene draws both fighters from their designs (portraits beside the names).
- `data/arms.json` + `systems/arms.ts`: 11–15 weapon kinds per era I–VI (stone and copper, bronze and iron, steel,
  powder, steam, lightning), gated by the realm's techs (Firearms, Dragonbane, Rifled Guns, Arc Cannon…) and some by
  people (dwarven war-hammers, goblin hand-cannons). Each kind × 6 era materials × 8 makes in the people's style ×
  20 finishes (each culture favours 4) × 5 qualities fitted to the person (rulers and generals fine, champions
  masterwork) gives **52,800–72,000 weapons per era**. Mages carry their element's arcane arms. A House at least
  60 years old keeps a **named heirloom** ("Oathkeeper, the longsword of House X") carried by its ruler or
  champion. The weapon's bonus feeds duel skill.

Liberties taken in M8f:
- Designs are cosmetic and do not change history; a weapon changes when the realm reaches a new era (re-armed).
- Ageing, wounds and corruption do not yet change a design; portraits keep their own face renderer.

**M8g (done): mythical creatures and bestiaries (§35.3, §35.4).**
- `data/creatures.json`: 50 archetypes (griffin, roc, manticore, basilisk, kraken, troll, wendigo, will-o'-wisp,
  tree-shepherd, unicorn, phoenix, golem, sphinx, sand-wyrm, barrow-wight, siren, thunderbird, hell-hound, naga…).
  Each has a body plan, design tags, home biomes, origin (land, divine or both), nature (raider, guardian, boon,
  trickster), danger, lifespan, the god domains that place it, and whether it is unique.
- `systems/creatures.ts` (yearly, order 122):
  - **Land-born** creatures appear near towns in fitting biomes. In False Idols/Mixed worlds, tier 2+ gods set
    **divine** creatures at their holy cities. The player can do the same with the Wonder power **"Set a creature in
    the world"** (any archetype, or one that fits the land).
  - **Raiders** prey on nearby towns and become **legendary** after 120 kills. A town's bravest notable may answer
    with a duel to the death (§35.8), which uses the creature's design in the duel scene.
  - **Guardians** watch their holy cities, **boons** make nearby towns thrive (+0.2% a year), and **tricksters**
    lead notables away or make mischief.
  - Non-unique kinds breed young near their parent; all wander their biomes and die of age (unique ones pass into
    legend).
  - Setup option **Mythic creatures**: Off · Rare (default) · Common. Rare means about 6–14 alive at once.
- Creature cards show the design figure, look, nature, origin (and god), haunt, kills, fate and slayer.
- **Bestiaries** (`bestiary.ts`, a pure view): every culture and faith has 120 creatures, 120 legends and 110 beasts.
  - Real entries come first: creatures that haunt its towns (marked "real"), and legends from its own chronicle
    (duels, raids, sieges, ghosts and saints, wars in heaven), at most 6 of a kind.
  - The rest are told in the culture's own words: local names, lore lines, gods they are sacred to, legend titles
    with heroes named in their tongue, and morals. 40 creature entries are shared by the whole race.
  - Beasts come from the homeland's biomes first; distant beasts are "known only from travellers' tales".
  - Culture and faith cards have a **Bestiary** sub-tab. The Codex has a **Bestiary** tab with sub-lists Creatures
    (real ones, living and dead) and Bestiaries (one per culture and faith).
- Chronicle events `creature_*` have animation recipes.

Liberties taken in M8g:
- Creature numbers are deliberately low so dragons stay the world's great monsters. Over 1,000 years on Rare, about
  40 creatures kill a few thousand people in all.
- Creatures do not yet change wars or sieges directly; guardians add story, not strength.

**M8h (done): 10 variants per event animation (§35.7).**
- Every chronicle event type now has a recipe (`climate_age_end` was the last one missing). `animations.json`
  defines 10 shared **variants**: plain, swift, lingering, dense, sparse and broad, warm, cold, echo, grand (a ring
  frames it) and heralded (a sparkle opens it). Each changes motion speed and timing, particle density, size,
  colour (hue shift) or framing.
- `fx.ts` picks a variant by a hash of the event (id and type), so repeats of the same kind of event look different
  but a given event always plays the same way. A recipe can override any variant field per index; raids, battles
  and duels have their own. Reduced motion always plays the plain variant.

Liberties taken in M8h:
- There is no sound system yet, so variants have no sound cues; they will get them when audio lands (M9).

**A2 (done): event scenes.**
- `ui/eventScene.ts` + `data/scenes.json`: 20 painted scene kinds. Burning town, a city falling (the attacker's
  banners advance), eruption, coronation (a crown descends), schism (a temple splits into two lights), hatching,
  plague, battle (two realms' lines meet), wonder rising, a dragon falling, wings over the land, mourning candles,
  war in heaven (two gods' lights clash), founding, the sea, temple, discovery, a creature in the mist, the long
  winter, an omen.
- Each is a skyline seeded by the place under a sky that fits, with its own motion, the realms' colours, the
  Chronicle's words and the place and year. It lasts about 6.5 s (2.2 s with reduced motion); click, Esc or Space
  skips it.
- `byType` maps 100+ event types and Moment kinds to scenes; `byCategory` is the fallback.
- When scenes play:
  - Importance-5 events always (while time runs, below Max speed, outside a city).
  - Importance-4 events when watching at 5 years/s or slower.
  - Every resolved Moment that was followed in a saga, held for the god, or touched by its hand; duels play the duel
    scene instead.
  - Any importance-3+ entry with a scene has a ▶ button in the Chronicle to replay it.
- At most 2 scenes wait in a queue; scenes never overlap a duel. Setting: "Scenes for the greatest moments".

**A1 (done): time-lapse atlas.**
- The worker keeps a decade-by-decade record (`sim/atlas.ts`): who held each tile (run-length coded), every realm's
  centre and size, every town's people, and the decade's greatest headline. Past 700 frames it thins the record
  and halves its pace, so a full 10,000-year run stays small. Rewinding drops the frames past the new year.
- 🗺 Atlas (top bar) pauses time and opens the replay. You can play or pause, scrub, and pick a pace (1–10
  decades/s). The map shows the world's biomes, each realm's tint and borders, towns sized by their people, the ten
  largest realm names, the year, and the decade's headline. Keys: Space, ←/→, Esc.
- **Export video** replays the whole history and saves it as a WebM file.
- **Liberties:**
  - WebM video instead of GIF: browsers record WebM natively; a GIF encoder would add a dependency for a worse file.
  - The base map uses today's land and biomes (sea-level change is not replayed).
  - Filtering to one saga came with A5.

**A4 (done): family-tree viewer.**
- "Open the family tree ▸" on every House card, and on a character's card, which centres the tree on them.
- `sim/familyTree.ts` lays out each member under their parent of the same House. Each card shows:
  - a portrait, life years, title or role, and marks (🐉 rider, ✦ mage, ⚔ champion);
  - their dragon;
  - their spouse with the spouse's House; a spouse of another species or culture is marked ⚭ in green, with their
    people.
- A member who founded a **cadet branch** shows "⤷ House X". Click it to open that branch's tree; Back returns, and
  the branch's header links to its parent House.
- The side bar lists the line's **dragons** (and their riders) and all its cadet branches.
- "Only lines that go on" (on by default for Houses of 60+ members) hides lines that ended without living heirs or
  branches. Any card folds or unfolds its descendants. Zoom with +/− or Ctrl+wheel; portraits are drawn as they
  scroll into view, so a 900-member House stays smooth.
- **Liberties and observations:**
  - The tree also opens from a House saga (see A5).
  - Marriages across species are rare in practice: they need the hybrid people to exist first (§9.6), and notables
    marry within their realm. Cross-culture marriages are also rare (2 of ~2,000 by Y1000, seed 11). Revisit in the
    M9 balance pass.

**A5 (done): story threads.** `storyThreads()` in `sim/sagas.ts` reads the record and the state and finds stories
as they form. It is read-only: finding a story never changes it. It finds:
- **holy wars** still being fought;
- **feuds**: two living Houses whose blood met at least twice in 300 years in duels, usurpations or contested thrones;
- **a House rising**: 10–80 years old and already ruling a realm;
- **a House failing**: 150+ years old and 30+ strong, down to its last one or two;
- **a dragon's grudge** against a living town.

These join the first-pass list ("Stories worth watching", now up to 14), each with its hook and a Follow button;
once followed, a story has its own timeline.

In the saga panel:
- a House member links to its **family tree** (A4);
- any saga with realms opens the **atlas** filtered to it (A1). It shows only the tale's realms, picked from its
  timeline with recent and important entries weighted more, tinted and named while the rest fade.

**M9b save/load (done).** A world can be saved and loaded at any year.
- Format (`worker/saveFile.ts`): an `ARK1` line, a one-line JSON header (name, year, seed, mode, date, setup), then
  the gzipped state. Typed arrays, Maps, Sets and non-finite numbers are tagged so they survive JSON.
- The terrain grid is not stored: it is rebuilt from the seed and setup on load. The save keeps the full state, every
  PRNG stream's position, the followed sagas and the atlas frames, so a loaded world plays on exactly as it would
  have (tested: identical after 200 more years). A Y300 save is about 0.7 MB.
- The 💾 Saves panel keeps named slots in the browser (IndexedDB), and exports and imports `.ark` files.

**M9 tuning (first passes; liberties noted).**
- **Batch runner:** `npm run batch -- --modes WRECK,TWILIGHT_OF_DRAGONS --seeds 1-8 --years 10000 --jobs 4 --out
  report.md` plays seeds headless in parallel and checks them against the per-mode sheets in `data/balance.json`
  (min/max, share of seeds, happened, by year). `sim/metrics.ts` samples each run. "Lost" techs are counted two ways:
  lost to the whole world (`lost.*`) and lost by any one realm (`realmLost.*`).
- **Performance:** about 40 years/s headless over 10,000 years (32–54 by seed), against §17's 85. Gains came from
  caches (active wars, generals, living mages), faster hex neighbourhoods, and spreading slow work out. Liberties:
  record decay runs every 4 years (4 years' worth at once), and calendars spread between realms every 5 years.
- **Wreck vs §17, 8 seeds (w5):**
  - ✅ founding Houses gone (all by ~Y920); iron lost by ~Y38; calendar ~Y124; gunpowder ~Y1050; 15–30k dragons
    hatched; dark ages and weaponized flights; the founding city unburned in 2 of 8.
  - ✅ **all 7 dragon species survive in 8/8** and ~300 dragons are alive (was 0–58).
  - Near: riders at the end 9 (target 10–25); golden ages 6 (target 1–5); dragons killed ~9k (target 4–8k);
    printing ~Y3660 and steam ~Y5000, but they vary widely by seed.
  - ❌ humans ~12M (target 50–100M), though the world holds ~38M: Orc-Men and Dwarves take much of it, and pure Orcs
    are absorbed into Orc-Men by ~Y8000. Electricity is never reached (Era VI is optional, off by default).
  - ❌ steam is never lost to the whole world; single realms lose it often (~200 times per run).
- **Liberties in this pass:**
  - Dragons: young mortality lowered (juvenile 0.015, young 0.005).
  - A world-scale scarcity factor (up to ×3 on breeding and young survival when fewer than ~450 are alive).
  - The survival floor is per species, plants a clutch of 2–3 eggs, and can bring a kind back for up to 400 years
    after its last dragon died. It uses any remote volcano when its climate no longer exists.
  - None of these dragon recoveries apply in a Twilight start.
  - Techs: research scale 0.11; Era IV costs ×1.5 and Era V ×1.4 (printing 190k, universities 220k, steam 560k);
    industrial maintenance lowered so mid-sized realms can keep it; industry raises food more (steam ×2, rail and
    smelting ×3).
  - **Era pace** setup option (Slow 0.5 / Normal 1 / Fast 1.6), multiplying research (F10).
  - A rider "golden age" is a run of 50+ years with 25+ riders.

**M9b polish (done):**
- **A6 Legends page:** 📖 Legends (L) shows the top 50 stories so far.
  - Scoring: `sim/legends.ts` scores every person, House, dragon, realm, town and great war named in the Chronicle by
    its ten greatest moments. Moments are weighted by importance, the dead, reversals and firsts; at most three of
    one kind count; a long story counts more.
  - The page caps each kind so no single kind fills it.
  - Each story gets a title, a line of facts, its greatest moments (at most two of one kind), the people named, a
    map still from its peak year (tale's realms tinted, place ringed), and "Jump to Y…" in the atlas.
- **A6 wiki export:** Export wiki saves the whole run as one HTML file that works offline (~10 MB at Y1350).
  - Pages: people (top 700), Houses, dragons, realms, towns, great wars, peoples, cultures and faiths.
  - Each page has portraits, arms or dragon figures, linked facts, and its Chronicle entries with the names linked.
  - Also: the world map, the Legends with their maps, an index per kind, and name search.
  - Liberty: one file rather than a folder of pages, so it is a single download.
- **A7:**
  - The atlas follows the colour-blind palette.
  - Relief gets a colour-blind ramp that is readable by lightness alone.
  - Keys open the panels: A atlas, L legends, S saves, K achievements; G sagas and H heavens as before.
- **Achievements (§30):** 33 data-driven checks in `data/achievements.json` (types: year, first, tech, pop,
  species, stat, god acts, custom).
  - The worker checks them every 10 years and never in Sandbox.
  - The browser keeps them across worlds, with a toast when one is earned and a list under 🏆 (K).
  - Faction Mode ones were added in M10 (7).
- **Adaptive music and ambient sound (§31):** `ui/music.ts`, synthesized live with Web Audio (no recordings).
  - It follows the town nearest the centre of the view.
  - Scale: from the culture and people (e.g. Elves lydian, Dwarves low aeolian or phrygian, Orcs phrygian dominant).
  - Instruments by era: frame drum, flute and vocal drone → lute, strings and timpani → brass and machine ticks.
  - Layers: war drums and a faster pulse for a realm at war; sparse and low in plague or the dark years; a drone
    for the dark years; a low build as a Burning Flight nears, and a swell as it launches.
  - Stingers: a chime per magic element, a four-note motif per rider House, a drum roll for great wars.
  - Ambient: sea, wind, crowd by town size, volcanic rumble, wingbeats during flights.
  - Music and ambient volume are in Settings. Sound starts on the first click or key (browser rule).
  - Liberty: synthesized rather than recorded stems.
- **Mods (§30):** a mod is a JSON file of changes to the content files (`src/mods.ts`; format in
  `public/mods/README.md`, with an example).
  - Merge rules: lists with ids merge entry by entry (override fields, add new entries with every required field,
    `$remove`); other values replace values of the same kind; problems are reported and skipped.
  - Sources: the game's `mods/` folder (listed in `mods/index.json`) and files imported in ⚙ Settings → 🧩 Mods,
    which has on/off switches, load order and the problems found.
  - Loading: mods are merged before the game loads, in the page (`src/boot.ts`) and in the worker
    (`worker/boot.ts`); changes apply on reload.
  - Saves record the mods a world was made with and warn when they differ.
  - Liberty: no scripting hooks yet (as §30 allows).
- **Tutorial (§31):** 🎓 Learn to play on the setup screen (or ⚙ Settings → Start the tutorial). It plays Wreck –
  Humans on seed 1 with a coach card that points at the right control.
  - Teaching steps: the Wreck, map modes, letting time run, the powers (✦), Sagas, Legends and the Atlas.
  - Story steps wait for the real moments and stop time for each lesson: books copied onto clay, iron lost, the
    first Burning Year (switch to the Dragons mode), a scribe's calendar, the first split into realms, a stolen egg.
  - Each story step has a fallback year and a "not yet" text if its moment is late.
  - At Y500: "now play the rest yourself", and the same world goes on.
- **Still open:** share codes (a save is a file for now).

**M10 Faction Mode (§2.6), done:**
- **Setup:** "Play as: The god / A people's ruler" on the setup screen, then the people to lead and a "Chosen
  People" checkbox. Saved in the setup as `player: {species, chosen}`, so it replays and saves like any world.
- **Your realm:** you lead the largest realm of your people. If your people have no realm yet (Wreck), the game
  waits for the first to rise. After 600 years with none, you lead the greatest realm there is.
- **If your realm falls,** you go on as its heir. The heir is chosen in this order:
  1. its largest breakaway;
  2. whoever holds its old capital;
  3. the largest realm of its people.

  A "player_succession" entry records it, and the 👑 Rule panel lists every realm you have led.
- **👑 Rule (R)** sets the realm's policies, which are acts (`rule:policy`, `rule:war`, `rule:peace`,
  `rule:research`), recorded and replayed like god powers:
  - **War:** peaceful / defensive / opportunist / aggressive.
  - **Settling:** slow / normal / fast.
  - **Dragons:** leave be / as usual / steal eggs / hunt.
  - **Riders' flights:** forbid / rider's choice / order them.
  - **Research:** a favoured line, or a tech to aim for.
  - **War on a neighbour** you have contact with.
  - **Sue for peace:** the enemy accepts more readily when it is losing, tired, or the war is long.
- **Liberty:** policies tilt the realm's own AI; they do not replace it. Exactly how:
  - **War:** an aggressive realm is ×2.5 as warlike; a peaceful or defensive one never starts a war, and a
    peaceful one seeks peace twice as often.
  - **Settling:** colonising is ×0.4 when slow, ×2.2 when fast.
  - **Dragons:** egg theft is ×0 under "leave be", ×4 under "steal eggs", ×0.5 under "hunt"; hunting raises the
    kill chance ×1.6.
  - **Research:** the favoured line is ×4, and the aimed-for tech comes first.

  This keeps the world alive and a 10,000-year run playable without micromanagement.
- **God powers:** the ✦ menu is hidden. A Chosen People may still cast the Whispers tier.
- **Following and achievements:** the camera's saga follows your realm automatically. 7 faction achievements:
  - a crown held 100 years;
  - a thousand years of rule;
  - an empire of 40 towns;
  - the first realm still standing at the end;
  - leading a successor after a fall;
  - 5 dragon riders;
  - Steam.

**Next:** package the game for easy download and play. *(Done in §42.1: the Tauri desktop app.)*


**Expansion backlog:** Halflings/Gnomes, Merfolk, sapient elder Sun Dragons.

---

## 19. Decisions log
| Topic | Decision |
|---|---|
| River of Dragons | Removed. Replaced by volcano-local **Burning Flights** (approved). |
| Dragon species | Keep the 7 original species in §6.2. |
| Player role | **God with god powers**. Faction Mode is a separate mode. |
| Platform | TypeScript + WebGL (PixiJS), desktop via Tauri, also runs in the browser. |
| Look | Clean and detailed (§14.1). |
| Title | **Arklandia** |
| Magic | Very rare gifted births (1 in 500,000), random element, teachable once discovered (§21) |
| Tone | Frank and realistic, including atrocities (§22) |
| Fixes & additions | All approved (§20, §23–§31) |
| God powers | Broad catalogue across 12 domains (§2.3) |
| Character editing | Divine Ledger: one-click champions, prophets, blessings, curses; search, raise commoners, quests, Sandbox editing (§2.5) |
| Visual world (v0.7) | Not only text: every city, culture, people and character is drawn, unique and zoomable; architecture shows what a place knows; advancements are visible; everything is organised in tabs (§33). Built as M7v, right after M7. |
| Additions A1–A8 (v0.7) | All eight approved: time-lapse atlas, event scenes, culture-view maps, family tree, story threads, Legends wiki, accessibility, early race balance (§33.6). |
| Animation (v0.7) | **The whole world is animated, and every action and reaction has an animation** (§33.7). Data-driven recipes, cosmetic only, speed-aware. |
| Saga Mode (v0.8) | **The god can follow chosen stories and influence even small events.** Important battles and turning points do not resolve at once: they become Decisive Moments that wait for the god, with odds that nudges can shift (§34). |
| Living world expansion (v0.9) | **One design system for every living thing (1,000+ designs per body part); arms by era for every race, culture and person; mythical creatures placed by gods or born of the land; 100+ creatures, legends and beasts per race, culture and faith; afterlives by faith; wars of the gods spilling into holy wars, the winner's culture usually winning; every event animated with 10 variants; watched death duels.** Catalogs are data + seeded grammars, since cultures and faiths are born in play; mythic creatures default to Rare with an Off option (§35). |
| M9 balance liberties | Dragons recover from scarcity and a kind can return from a hidden clutch for up to 400 years (never in Twilight); tech costs and research pace retuned; Era pace option; batch metrics count steam lost per realm as well as worldwide (see M9 notes in §18). |
| M9b liberties | Wiki export is one offline HTML file; music is synthesized live rather than recorded stems; mods are JSON merges without scripting. |
| M10 liberties | Faction Mode policies tilt the realm AI (multipliers) rather than giving direct control; if your people have no realm, you wait up to 600 years before leading the greatest realm; heirs are chosen breakaway → holder of the capital → largest realm of the same people. |
| Divinity modes | True God (default), **False Idols**, Mixed. Peoples invent gods modelled on real-world religious development; the gods manifest in the Heavens, have powers that scale with worship, and each interprets the player differently (§32) |
| Variety engines (V1, user-requested) | Every playthrough differs: 147 weapon kinds; each culture gets smithing schools in its own tongue, a motif and a signature weapon per era; heirlooms 60×60 plus native names; arcane arms by grammar; 44 creature kinds invented per world on top of 100 known; god epithets and myths from grammars; 20 pantheon styles (§36). Cosmetic draws use their own seeded streams so history is unchanged. |
| Cosmetic catalog (V2, user-requested) | Every character's look is one combination of 12 catalog slots (~917 billion), given by a one-to-one map from their id seeded by the world: **no two people of a world share a look**. Cultures have their own helm, harness, pauldrons, crown and metal; warriors and rulers wear their realm's tabard and arms; the weapon they carry is drawn on the portrait (§36.4). |
| Live sandbox rework (V5, user-requested) | The game plays like a live god-sandbox: little people, soldiers, creatures and dragons move on the map; smooth zoom to 7×; a bottom **god bar** of power categories (click a power, click the world; Sandbox worlds paint by dragging); clicking a unit opens it. Our own art and UI, not a copy of any other game's look (§37). |
| Title screen and Catalog (V3) | An animated title screen over the drifting world (New world / Quick start / Learn to play / Load), Cinzel and Inter type, and a Catalog panel (faces, armouries, creatures, counts) (§36.5, §37.6). |
| Art variety (W1–W2, user-requested) | Every drawn thing has hundreds to thousands of looks, dealt one-to-one where it matters so no two in a world look the same: map people, mounts, creatures, dragons, crowds, portrait colours, culture war gear, heraldry, buildings, Great Works, terrain marks, volcanoes, ships, wagons, banners, event animations and glyphs, creature designs. All cosmetic: no effect on history (§38). |
| Possible peoples (X3, user-requested) | 100 new peoples from shared fantasy, myth and folklore archetypes, each original and as deep as the classic five: biology, land, mind, polity, voice, gods, music, arms, map style, look (76 features), a sub-variant, a Wreck founding. Each world draws 4 by its seed (configurable), or the player chooses them. Any can found a Wreck or be led. Slow breeders get r ≥ 0.007 and coast ≥ 0.85 so all 100 survive as founders (§39). |
| Time flow (Y1, user-requested) | **Default pace: 1 day a second, 365 seconds to a year** (Day, Week, Month, Year, 10y, 100y, Max; keys 1–7). The history still steps a year at a time, so it stays deterministic and replays exactly; the clock between steps shows season and day, and drives the living folk on screen. Overrides the "1 year a second" feel of §2.1 (§41.1). |
| Living encounters (Y2, user-requested) | **Every being on screen notices every other it crosses, always, and decides what to do.** A data-driven grammar of 87 intents × 16 manners × 23 responses × 5 outcomes, weighted by traits, needs, memory, kinship, realm, war, faith, roles, power, place, weather and season: 31,120 distinct behaviours across 8.2 million situations, plus 25 solitary acts with the land. Life nearby feed (L) (§41.2–41.3). |
| Divine Favor (Y3, user-requested) | **Removed: the player is an almighty god.** No Favor costs, income, meter or "forgotten" limit; belief still shapes history. A Divine Hand wager is any wager where powers were used (§41.4, amends §2.2–§2.4). |
| God bar (Y3, user-requested) | 12 new world powers in the old categories, and 4 new categories (Hearts, Beasts, Skies, Hand) of 45 touches on the living folk: kindle friendship, sow rivalry, festival, summon a herd or pack, weather over a place, scatter, gather, lightning… (§41.4). |
| Desktop app (Z1, user-requested) | **A downloadable desktop game with its own icon**, built with Tauri as §18 planned: installers for Windows (desktop shortcut ticked by default), macOS (universal .dmg) and Linux (.AppImage, .deb, .rpm; the first run puts an icon on the desktop and in the app menu). Built by the *Desktop app* workflow on a version tag; opens maximised and full screen (F11 or F toggles) (§42.1). |
| Songbook (Z2, user-requested) | **500 fantasy songs to shuffle through**, all original, composed by the game itself from recipes in 16 styles (tavern, reel, lament, ballad, elven air, dwarven forge hymn, march, battle anthem, dragon epic, sea shanty, court dance, lullaby, mystic air, pilgrim chant, hunting song, desert caravan), about 27 hours in all. A player with catalogue, search, favourites and a shuffle that can follow the world's mood. Liberty: composed rather than recorded or taken from elsewhere, to keep the download small and the licences clean (§42.2). |
| Full screen and tooltips (X1–X2, user-requested) | Full screen by default from the first click (setting, ⛶ button, F key); a GitHub Pages workflow and web manifest so it runs in its own tab; a shared hover and focus tooltip on every control (§40). |

---

## 20. Approved fixes (these override earlier sections where they conflict)
| # | Fix |
|---|---|
| F1 | **Founder vigor:** any population under 500 gets r × 3, tapering linearly to × 1 at 2,000. It applies to every race, which keeps the Elf and Dwarf Wrecks viable. |
| F2 | **Inbreeding pressure:** a marriage between characters who share an ancestor within 3 generations gives the child doubled trait-mutation noise and −30% fertility for the couple. Founding Houses are pushed to marry out, into natives or other Houses, which feeds hybrids and mixed Houses. |
| F3 | **Shaman lore and Tally Stones:** Orcs (and any non-writing culture) keep oral calendars through long-memory shamans (2% decay, plus a chance the period is garbled by ±1–3 years). Tally Stones are an Era I medium (0.5% decay) that holds calendars and counts but not techs. |
| F4 | **Holds are not dragon-proof:** underground holds need surface farms, pastures, and timber, which raids and flights hit. A dragon can **besiege a gate**, sitting on it for 1–5 years, which starves the hold unless it has Fungus Farming. |
| F5 | **Goblin brakes:** warren factions have a small max size (low leadership), fracture often, feud among themselves, and take +50% plague lethality from density. |
| F6 | **Chronicle compression:** each event gets an importance score of 1–5. Levels 4–5 are kept forever, and levels 1–3 are merged into era summaries after 500 years. |
| F7 | **Notable cap:** at most about 6,000 living notable characters. Notability is earned (role, deeds, House rank, **being gifted**) and lost through obscurity. |
| F8 | **Burned vs. bled:** evacuation saves people, not buildings, granaries, or records. Settlements track "never burned" and "never lost a life to dragons" separately. |
| F9 | **Eruption resets:** an eruption shifts its volcano's flight cycle (new phase, period ±0–10 yrs). Old calendars quietly become wrong until a scribe re-derives them, and towns that trust a broken calendar get caught. |
| F10 | **Per-mode targets:** every start mode has its own balance sheet in the batch tuner, plus an optional era-speed multiplier. |

---

## 21. Magic

### 21.1 The Gift
- **Chance:** each birth has a **1 in 500,000** chance of being **Gifted**. The chance is the same for every
  race and only luck decides it. It is **not inherited**, so mage dynasties and breeding programs fail (but
  rulers try anyway, see §22).
- **Births are counted from PopulationGroups**, so even unnamed commoners can be gifted. A gifted child
  instantly becomes a notable character (F7).
- **What this means in practice:** a 100-person Wreck sees its first gift after thousands of years, if ever.
  A 10M-person world gets roughly one per year, and the 70M endgame several per year. Over a 10,000-year
  Human Wreck, expect roughly **800–2,000 gifted births in total**. Magic stays rare, late, and precious, and
  most early-history players never see it.
- **Element:** drawn uniformly at random from the 9 elements below.
- **Awakening:** the gift shows itself between ages 6 and 16, usually by accident. What happens next is a roll
  on the local faith's magic stance (§21.5) and the family's traits: **hidden** (the family conceals it),
  **revered**, **claimed** by a ruler, **sold**, **killed** (the infanticide and witch-drowning of §22),
  or **flees**.
- **Rank 1–5:** raw power is rolled at awakening (most are 1–2, rank 5 is about 1 in 50). It grows +1 with
  training or great deeds, up to the rolled cap + 1.
- **Gifted lifespans** are their race's normal lifespan. The rare rank 5 lives ×1.5.

### 21.2 The nine elements (tied to the world)
Seven elements mirror the seven dragon species, and two come from the land and sea. A mage has **affinity**
with its matching dragon species: +bond chance, resistance to that breath, and a small chance to calm a
raid or redirect one dragon of a Burning Flight.

| Element | Dragon kin | Sim effects |
|---|---|---|
| **Fire** | Magma Wyrm | War power (rank × 3% army). Can **hatch eggs without a forge**, which makes an early rider possible. Clears forest for farms. Smelting bonus (can keep Iron alive below the maintenance threshold). |
| **Frost** | Frost Drake | Preserves food (−50% famine deaths locally). Freezes rivers for armies. Shields against fire raids. |
| **Storm** | Storm Drake | Sinks fleets. Shatters sieges. Lightning can bring down riders. |
| **Wind** | Dune Dragon | Ships cross oceans faster with fewer Seaworm losses. Can carry plague away or bring it. Drives sandstorms. |
| **Earth** | Bog Hydra | Mining and holds (+ore, +underground depth). Walls and Great Works build ×2 faster. Can cause **earthquakes** and **find ruins**. |
| **Water** | (Seaworms) | Irrigation (+fertility). Floods. Can **calm or call Seaworms** around a ship or a coast. |
| **Light** | Sun Dragon | Healing of wounds. Morale. Lifts ash dark years locally (+harvest during volcanic winters). Reveals hidden people and things. |
| **Ash** | Ash Serpent | Plague and curses. Choking smoke in battle. Resists eruptions. The most feared and most hunted element. |
| **Life** | — (forests) | Healing of plague (−lethality locally). Harvest boosts. **Animal bonding** (mounts, and +dragon bond chance for anyone it teaches). |

### 21.3 What mages do (character actions)
Mages use the normal action system (§8.3), weighted by their traits: serve a ruler (war, harvest, building),
heal, hide, wander, hunt dragons, try to bond a dragon, found a sect, seize power (**mage-kings**,
magocracies), take revenge on hunters, or **study the gift**, which leads to teaching (§21.4). Mages can be
killed in battle, by assassins, by dragons, or by mobs. Famous mages get Chronicle threads and Legends entries.

### 21.4 Learning magic (teachable once discovered)
Born gifts are pure luck, but peoples can eventually learn to **train** magic:
1. **Codification:** a gifted mage who chooses to **study the gift** (high curiosity) and lives long enough
   (≥ 20 years of study) rolls to write a **Codex** of their element. A Codex is a **record** (§9.3): it can be
   copied, stolen, burned, lost in ruins, and rediscovered. Elves and long-lived races codify far more often.
2. **Willingness:** the mage must **want** to teach (high empathy or ambition), and their culture must allow
   it (faith stance not *Burn*). Mages who were hunted rarely teach outsiders. Dark Elf and tyrant mages
   teach only kin or slaves.
3. **Ability:** a settlement with a Codex can train **Learned mages** from ordinary people with
   **aptitude** (about 1 in 2,000 people have aptitude in a given element, so a Codex unlocks far more mages
   than births do). It needs a teacher or a Codex plus an **Academy** (a Great Work, §25) for large-scale
   training.
4. **Limits:** Learned mages cap at **rank 3** and only in the Codex's element. A gifted mage can learn a
   second element from a Codex (rare and prized).
5. **Spread:** Codices spread like tech (trade, conquest, theft, and translation, which needs a shared or
   learned language). An era of **schools of magic** can emerge, and collapse with the libraries that held
   them.
6. **Dragon Blood:** a hunted resource (§6.8) that acts as a **reagent**: +1 rank for a mage's next great
   act, or +training speed. This ties magic to the hunting economy.

### 21.5 Faith stances on magic
Each faith takes a stance alongside its dragon stance: **Revere** (mages become priests and saints),
**Regulate** (mages are licensed, branded, and conscripted), or **Burn** (witch hunts, which kill most
gifted children at awakening). A visible god miracle (§2.4) pushes faiths toward Revere ("the god's
chosen"). Disasters blamed on Ash or Storm mages push faiths toward Burn. Stances can **schism**.

### 21.6 God powers and magic
New powers: **Kindle a Gift** (Wonder tier: make a specific child gifted, with an element you choose),
**Reveal a Codex** (Whisper tier), **Snuff a Gift** (Blessing/Curse tier). Gifts made by a god count as
miracles for Divine Favor and belief.

---

## 22. Tone & Content
- The Chronicle is written as a **frank, unflinching historian**. It records what realistic history (and a
  world with dragons and magic) would contain: massacres, sacks of cities, mass burnings by dragons,
  executions, torture of captured riders, slavery and slave raids, **witch hunts and drownings of gifted
  children**, **mage-breeding programs** and the cruelty around them, human sacrifice to dragons and
  volcanoes, famine cannibalism, plague pits, mutilation of prisoners, poisonings, kinslaying, genocide
  of rival races, and weaponized Burning Flights.
- **Style:** factual, specific, and named ("In 8303 Queen Tilda Vain turned the flight of the Ashen Maw on
  Longwick; 63,000 burned, and the survivors were sold to the salt mines of Fenthorp"). It does not glorify
  and it does not linger in gratuitous detail. **Sexual violence is never depicted.**
- **Chronicle intensity** setting: *Unflinching* (default, everything named), or *Restrained* (atrocities
  summarised, e.g. "a massacre occurred"), for players who want it.
- Atrocities have **systemic consequences**: centuries-long grudges, refugee waves, faith schisms,
  rebellions, curse-legends in name drift ("the Burned Shore"), and Legends entries.

---

## 23. Climate over millennia
- A slow **global temperature curve**: random-walk cycles of 2,000–4,000 years with ±0.05 amplitude, plus
  volcanic-winter dips. It is updated every 10 years, and biomes are re-evaluated every 50 years.
- **Effects:** tundra and ice advance and retreat. Deserts spread in warm and dry eras (and from Dune Dragon
  raids). Forests shift. **Sea level** follows the temperature: coastal hexes flood (cities become drowned
  ruins), and land bridges open in ice ages (migration routes between continents).
- **Dragons follow climate:** volcano climate zones shift, so Frost Drakes push south in ice ages and Magma
  Wyrms and Dune Dragons spread in warm eras. A volcano whose climate no longer fits its species slowly
  loses breeding success, which drives succession wars and wanderers.

## 24. Ruins & Archaeology
- **Every fallen settlement leaves a Ruin** with whatever survived: record caches (books, codices,
  calendars), relics, Great Works remnants, dragon bones, and hoards. Ruins get more **buried** over time
  (harder to find, but better preserved).
- **Finding ruins:** explorers, curious characters, Earth mages, miners, and new settlers dig, with a chance
  based on curiosity and Earth magic. Finds give techs, codices, lost histories (which can correct
  garbled scripture), and prestige.
- The Lost Homeland (§3.3) is the biggest ruin of a Wreck. Every civilisation's collapse now creates more
  of them, so **later eras rediscover the earlier ones**.
- Map: a ruins layer, and a hover shows "what they knew".

## 25. Great Works
- Long projects (20–200 years) that rulers start based on ambition, piety, or fear. They consume wealth and
  labour, and can be finished by later dynasties or abandoned.
- **Types:** Great Library (records never decay while it stands), Academy of Magic (§21.4), Sea Wall (stops
  sea-level flooding and Storm Drake raids), **Dragon-Gate** (a fortified mountain pass: −70% raid damage
  behind it), Forge-Temple (+forge-hatching, +smithing), Colossus (faith and prestige), Great Canal
  (trade), Hold-Deeps (adds a 4th underground layer), Skyward Watch (calendar observatory: auto-detects
  flight-cycle shifts, F9), Ossuary of Dragons (prestige, dragon-bone stock).
- Great Works **become ruins** when their city falls, keep partial effects as ruins, and are major Legends
  material.

## 26. Name drift
- Every culture has a **phoneme set and sound-change rules** (e.g. drop the initial H, simplify consonant
  clusters, shift vowels, add a suffix).
- **Each generation (every ~25 years for Humans)** there is a small chance that one sound-change rule fires
  for that culture. It applies to that culture's place names, House names, and new personal names. Elves
  drift about 5× slower.
- Example: Hopestrand → Hopstrand → Opstran → Ostra. The Chronicle and inspectors show the **name history**
  ("Ostra, once Hopestrand").
- Cultural divergence forks the rule set, so neighbours drift apart ("Ostra" vs. "Hobströn").
- **Events can rename places:** conquest, atrocity ("the Burned Shore"), or a Great Work.

## 27. Era VI: Lightning (optional, off by default)
Electricity, Telegraph (calendar warnings spread instantly), Electric Light, Dynamo Works, Arc Cannon
(dragon-killing, which raises extinction risk sharply), Airships (dragon-free ocean crossing, and the first
non-dragon aerial warfare). It requires Steam plus COAL plus a large network population (1M). Storm mages
speed its discovery.

## 28. Legendary elder dragons
- At age 800 (or after 25 kills, or a famous deed), a dragon becomes **Legendary**: a generated name if it
  has none, an **epithet** ("the Ash Queen", "Kingsbane", "the Cold Patience"), and a **personality**:
  - **Greedy:** targets wealth, hoards grow, draws treasure-hunters.
  - **Wrathful:** provocation radius +2, never forgets an attacker's faction.
  - **Patient:** raids rarely but leads every Burning Flight and is hard to steer.
  - **Curious:** sometimes spares settlements, seeks mages and riders, more often accepts a rider late in life.
  - **Territorial:** fights every rival dragon, expands its lair claim to neighbouring volcanoes.
- Legendary dragons can become **gods of dragon cults** (Worship faiths, §12.1), receive sacrifices (§22),
  and have their own Chronicle threads and Legends entries.

## 29. Mounts & beasts
| Mount | Who | Biome | Effect |
|---|---|---|---|
| **Horses** | Humans, Orc-Men, Half-Elves | Plains, steppe | Cavalry doctrines (horse archers, knights). Faster migration and conquest. |
| **War-wolves** | Goblins, Orcs | Forest, swamp, tundra | Raiding cavalry. Night attacks. |
| **Great elk** | Wood Elves, Boreal Clans | Deep forest, tundra | Guerrilla mobility. Forest supply. |
| **Cave lizards** | Dark Elves, Deep Dwarves | Underground, caldera | Tunnel cavalry. Heat-resistant. |
| **Mountain rams** | Mountain and Hill Dwarves | Hills, mountains | Pass fighting. Pack trains for trade. |
| **Mammoths** | Ogre-Kin, Frost-climate cultures (in ice ages) | Tundra | Living siege engines. |

Domestication is an Era I–II tech, gated by the biome's wild herds and the population's animal_affinity.
Riding cultures gain animal_affinity over generations, which feeds back into dragon bonding.

## 30. Story & Meta features
- **Legends page:** an auto-curated **top 50 stories** of the run. Each story is a chain of linked Chronicle
  events (a rider bloodline's rise and fall, a Great Work's life, a legendary dragon, a gifted child's fate),
  scored by importance, casualties, duration, firsts, and reversals. Each entry gets a title, a short
  narrative, the named people, a **map snapshot** from its peak moment, and "jump to this year".
- **Achievements:** dozens, split across god mode, watch mode, and faction mode. For example: "Never
  Burned" (founding city untouched for 10k years), "Dragonless World", "Steam before Y3,000", "The Last
  House", "A Thousand Gifts", "Witch-Free" (no gifted child killed in 5,000 years), "The Quiet God" (win a
  prophecy using only Whispers), "Ostra" (watch a founding city's name drift 3 times).
- **Save, load & share:** a save is **seed + settings + start mode + mod list + intervention log**, so it
  is tiny. It can be **shared as a short code** (compressed and base-32) that replays the identical history.
  Full state snapshots every 100 years give fast loading and the rewind scrubber. Sim versions are stamped
  in the code so old codes stay valid.
- **Mod support:** every race, variant, element, dragon species, mount, tech, Great Work, god power, start
  mode, achievement, and Chronicle text template is a JSON or data file in a **mods folder**, with load order
  and validation. Mods can add new content and override values (scripting hooks are a later option).
  Shared world codes list the required mods.

## 31. Audio & Tutorial
- *(Since §42.2 the default music is the **Songbook** of 500 songs; this adaptive score remains as "World score".)*
- **Adaptive music:** layered stems chosen by **era** (Copper: drums, flutes, voices → Steam: brass,
  strings, percussion of machinery) and **region and culture**, with live layers for **state**: peace, war
  (war drums), plague (sparse, low), dark years (drone), Burning Year approaching (a low build that crescendos
  as the flight launches), magic awakening (a distinct chime per element), and dragon-rider events (a heroic
  motif per bloodline). The music follows the camera's focus.
- **Ambient sound:** sea, wind, volcano rumble, city crowd density, wing-beats on flights.
- **Tutorial (500 years):** a guided **Wreck – Humans** run on a fixed seed that follows the video's story:
  the seaworm wreck, copying books onto clay, losing iron, the first Burning Year, a scribe's calendar,
  the first civil war split, and a first stolen egg failing in a hearth. It teaches the map modes, inspectors,
  Chronicle, Legends, and each god power tier along the way, and ends with "now play the rest yourself"
  (continue the same world freely).

---

## 32. False Idols: pantheons, myths and the Heavens

### 32.1 Divinity modes (chosen at setup)
| Mode | What the peoples worship |
|---|---|
| **True God** (default) | You. Faiths form around your acts and interpret you (§2.4, §12.1). |
| **False Idols** | Their **own** gods, which grow out of their history and culture. Worship makes those gods **real**: they manifest in the Heavens and act on the world. You are still the one true God. |
| **Mixed** | Both. Some peoples find you, others invent gods, and the two kinds of faith compete. |

### 32.2 How gods are born (modelled on how real religions developed)
Religion evolves through stages, like it did in history. Each culture moves through them at its own pace:
1. **Animism:** spirits of places and forces (the river, the mountain, the volcano, the first dragon seen).
2. **Ancestor veneration:** the founders and great dead are honoured. Founding Houses become ancestor spirits.
3. **Nature gods:** the strongest spirits become gods of the things that matter most to that people.
4. **Pantheons:** gods gain families, marriages, rivalries, a ruler, and a cosmology. City states get patron gods.
5. **Reform** (optional, per culture): **henotheism** (one god above the others), **monotheism** (a reformer
   declares one god only, and the others become demons, saints or aspects), **dualism** (light vs. dark),
   **mystery cults**, **philosophical** faiths.

**Domains come from lived history, not a fixed list.** A god's domain is drawn from what its people
experience most, weighted by events:
| Experience | Likely gods |
|---|---|
| Volcanoes, Burning Flights | Fire, the mountain-mother, the dragon-lord, the burning sky |
| Dragons themselves | Deified Legendary dragons (§28); dragon-slayer heroes |
| Seaworms, voyages, the sea | Sea-king, storm-bringer, drowned-dead |
| Harvests, famine, rain | Earth-mother, rain-giver, grain-maiden, the dying-and-rising harvest god |
| War | War god, battle-maiden, god of oaths |
| Plague, death | Underworld lord, psychopomp, plague-bringer, judge of the dead |
| Forges, iron, forge-hatching | Smith god (often father of dragon riders in myth) |
| Records, the Dragon Calendar | Scribe or counting god, keeper of years, oracle |
| Magic births (§21) | Element gods matching the 9 elements; the Gift becomes "their touch" |
| Rulers, empires | Sky-king, god of law; **deified rulers** (imperial cult) |
| Trade, roads | Messenger, crossroads trickster, god of luck |
| Love, birth, the home | Hearth goddess (the Hearth Book's keeper), love, childbirth |

### 32.3 Pantheon styles (inspired by real-world traditions, never copied)
Each culture's pantheon takes a **style**. The style comes from its traits, environment, and government, and
it can change through conquest or reform. Gods get **generated names** from their culture's voice (§26), so
gods drift in name like everything else.

| Style | Inspired by | Signature features in the sim |
|---|---|---|
| **Olympian Court** | Greek | Human-shaped gods in one squabbling family on a sacred peak; a sky-father king; affairs with mortals produce **demigods**; heroes can rise to godhood. |
| **Adoptive Empire** | Roman | Absorbs the gods of conquered peoples by renaming them (**syncretism**); state cult; **deified emperors**; household gods. |
| **Grove & Triad** | Celtic | Many local gods of rivers, groves and hills; triple goddesses; a horned lord of beasts; druid-style priest castes keep oral lore. |
| **Sun Debt** | Aztec / Mesoamerican | The world owes the gods a debt. Offerings (including human sacrifice, §22) keep the sun moving. **World-ages** end in fire, and Burning Flights are read as the gods' hunger. |
| **River of Judgement** | Egyptian | Animal-headed gods; a god-king who is divine; the heart weighed in the afterlife; monumental tombs (Great Works); the dead need preserving. |
| **Celestial Bureaucracy** | Chinese | Heaven is a court with ministries that mirror the empire. Gods are promoted and demoted. Ancestor veneration. **Mandate of Heaven**: disasters prove a dynasty has lost it, which drives rebellions. |
| **Myriad Spirits** | Japanese (Shinto) | Countless spirits of places and things. Purity and pollution. Shrines everywhere; small, local, steady belief. |
| **Turning Wheel** | Hindu / Indian | A creator, preserver and destroyer; gods with many forms and **avatars** that walk the world; time in vast cycles; caste-like duty. |
| **Doomed Hall** | Norse / Germanic | Gods who know they will die at the world's end. Giants and dragons as their foes. Glorious death in battle brings the afterlife. |
| **Eternal Sky** | Steppe (Tengri) | One sky father and an earth mother, with shamans as go-betweens. Spirit journeys. Favoured by riders and horse cultures. |
| **City Thrones** | Mesopotamian | One god per city, housed in a ziggurat. Humans were made to serve the gods. Divine law codes. |
| **Twin Flames** | Zoroastrian / dualist | Light vs. darkness; fire temples; the final judgement. Other gods become angels or demons. |
| **Crossroads Spirits** | Yoruba / West African | Many spirits (orishas) with a remote creator above them; a trickster at the crossroads who carries messages; possession during ceremonies. |
| **Dreaming** | Aboriginal Australian | Ancestor beings who shaped the land; songlines along real paths on the map; tied to places, not temples. |
| **The One** | Monotheist reform | Emerges only through reform. A single god absorbs or demonises the others. Strongest when it works, but brittle when it fails. |

**Racial flavours** sit on top of the style:
- **Elves:** few, ancient star- and forest-gods, remembered accurately because the priests live 500 years.
  Their gods drift least.
- **Dwarves:** a Forge-Father, ancestor-kings of stone, oath gods, grudge gods. Mostly City Thrones or ancestor
  styles.
- **Orcs:** gods of strength and the hunt who must be "fed" with victories. Beast spirits; often Eternal Sky
  or Doomed Hall.
- **Goblins:** a swarm of petty gods of luck, fire-powder and theft, nearly all tricksters, who change
  constantly.
- **Humans:** any style. The most diverse.
- **Dragon cults:** any people near a Legendary dragon may simply worship the dragon. If the dragon dies,
  the god lives on (or becomes a myth).

### 32.4 Belief, power and manifestation
- **Belief** per god each year = Σ over worshipping populations (count × piety × devotion), plus temples, rites,
  sacrifices, and recent "answered prayers". Belief decays when a people stops worshipping.
- **Tiers:**
| Tier | Belief | What the god can do |
|---|---|---|
| 0. Notion | tiny | A name only. No power. |
| 1. Spirit | small | Local Whisper-level effects in one region of its worshippers |
| 2. Minor god | moderate | Blessings and curses in its domain; can answer prayers |
| 3. Major god | large | Wonders in its domain; names **prophets and champions**; demands offerings |
| 4. Great god | very large | Walks the world as an **avatar**; fathers or mothers **demigods**; can trigger Cataclysms in its domain |
| 5. Supreme | the largest in a pantheon | Rules its pantheon; can challenge **you** |
- Gods only act **through their domain and where they are believed in**. A sea god can't blight a mountain
  harvest; a storm god sinks fleets; a war god strengthens armies; an underworld god raises plague.
- Gods **forgotten** for long enough fade, die, or sleep. They can be revived when a ruin's records (§24) are
  rediscovered.

### 32.5 Gods as characters
Every manifested god is a full character with:
- **Names and epithets per culture** (one god can have several names through syncretism).
- **Domains** (1–3), **form** (human, animal-headed, beast, dragon, elemental, abstract), **sacred animal,
  symbol, colour, holy site**.
- **Personality:** the same 8 traits as mortals (§8.2), inherited from its culture's ideals. A war-loving,
  low-empathy culture makes cruel gods.
- **Family and relations:** parents, spouses, children, rivals; **Succession Wars** in which younger gods
  overthrow elders, the way Zeus overthrew the Titans.
- **Myths** (§32.7), **champions and prophets**, **temples and holy sites** on the map, and **demigod
  children** (mortal characters with divine blood: strong, long-lived, ambitious; elemental magic still only
  through the Gift, §21).
- **Goals:** gain worshippers, defeat rival gods, avenge desecration, keep their people alive, outshine you.

### 32.6 What the false gods think of you
Every god knows a greater power exists and interprets you through its culture, race, ideals, style and
domain. Its **stance** shapes how it acts:
| Stance | Typical source | Behaviour |
|---|---|---|
| **Servant** | Celestial Bureaucracy (you are "Heaven above the court"); Twin Flames (you are the Light) | Acts as your angel; shares Favor with you; carries out quests |
| **Rival** | Olympian kings ("the primordial chaos we overthrew"); ambitious war gods | Competes for worship; targets your champions and prophets; steals credit for your miracles |
| **Usurper** | Supreme gods of The One; ambitious, low-empathy great gods | Declares itself the true God; wages **War in Heaven** against you when strong enough |
| **Appeaser** | Sun Debt; Doomed Hall ("you are Fate") | Fears you; offers you sacrifices through its people; obeys if threatened |
| **Denier** | Myriad Spirits, Grove & Triad (local focus) | Ignores you and expects its people to do the same |
| **Seeker** | Scribe and wisdom gods, the curious | Tries to reach you; trades knowledge for favour |
| **Trickster** | Crossroads and goblin gods | Tries to trick you (and sometimes succeeds); bargains |

- **Misattribution:** when you act, mortals often credit their own god. That god gains belief and may claim
  the act ("our storm god sank the invaders", when it was you). Exposing the lie is a Faith power.
- **Revealing yourself** to a god changes its stance (awe, fear, or defiance, by its traits).
- Gods with different interpretations of you **argue** in the Heavens, and their peoples fight **holy wars**
  over it.

### 32.7 Myths from real history
- Chronicle events become **myths** over centuries. The story is distorted by name drift (§26), exaggerated,
  and attributed to gods:
  - Lucy Bray's calendar becomes "the Scribe-Goddess who counted the fires".
  - Fay J becomes a demigoddess, the Forge-Father's daughter.
  - The supervolcano becomes "the year the Sun-god died".
  - A massacre becomes a god's righteous wrath.
- Each myth links to the real events in the inspector, so you can compare **what happened** with **what they
  believe happened**.
- Myths feed back into the sim. They shape faith stances, justify wars ("the war god promised us that
  valley"), and inspire champions.

### 32.8 The Heavens (the divine realm view)
- A second map you can switch to: **the Heavens**. Each pantheon's realm is a floating land (a peak-hall, a sky
  court, a drowned palace, an underworld, a world-tree). Its **size and grandeur grow with total belief**.
- Gods appear as figures sized by tier, with relationship lines (family, alliance, rivalry, war) and their
  current scheme shown. Realms of dead pantheons become **ruined heavens** that can be revived.
- **Your realm, the Throne Beyond**, sits above them all. Servant gods' halls drift closer to it, and usurpers'
  halls build walls.
- **Events in the Heavens:** divine marriages, births of new gods, Succession Wars, syncretic mergers, War in
  Heaven. Battles in the Heavens **spill into the world** as omens, meteor showers, storms and eclipses, and as
  holy wars between peoples.
- Click a god to open its card (§2.5 Divine Ledger works on gods too), with Heavens powers (§2.3): speak,
  empower, diminish, bind, smite, elevate, merge, absorb, Trial of Gods.

### 32.9 Balance & tone
- Gods are strong but never all-powerful. Their reach is limited to domain and worshippers, so the mortal
  sim stays the core of the game.
- Divine acts follow §22: gods demand sacrifices, curse cities, and inspire massacres. The Chronicle records
  it frankly.
- **Achievements:** *God of Gods* (every surviving god is your servant), *Twilight of the Idols* (every false god
  faded), *Apotheosis* (one of your champions becomes a god), *War in Heaven* (defeat a usurper).

### 32.10 Data model (additions to §16)
```ts
interface God { id; names: Record<number /*cultureId*/, string>; epithets: string[]; pantheonId;
  domains: string[]; form; sacredAnimal; symbol; traits: Traits; belief: number; tier: 0|1|2|3|4|5;
  stance: "SERVANT"|"RIVAL"|"USURPER"|"APPEASER"|"DENIER"|"SEEKER"|"TRICKSTER";
  relations: { godId; kind: "PARENT"|"SPOUSE"|"CHILD"|"RIVAL"|"ALLY" }[];
  myths: number[]; champions: number[]; holySites: number[]; avatarCharacterId?: number; fadedYear?: number }
interface Pantheon { id; style: string; cultures: number[]; headGodId; realm: { kind; grandeur: number }; reformed?: string }
interface Myth { id; title; text; godIds: number[]; sourceEvents: number[]; distortion: number; createdYear }
```

---

## 33. The visual world & the Codex (v0.7, approved)
The user's direction: *the game is not only text*. Everything that exists in the sim can be zoomed into and
seen, and every instance looks like itself. All visuals are **derived, never stored**: they come from the
sim state plus seeded hashes of entity ids and culture voices in `src/render/`, so the sim core stays pure
and deterministic and old saves draw the same. Style kits are data (`src/data/architecture.json`,
`src/data/portraits.json`) for mods (§30).

### 33.1 Zoom levels (extends §14.1)
1. **World:** continents, colour washes, volcano glows, cities as dots.
2. **Region:** settlement icons drawn in their culture's style and era, roads, flights, armies, dragons.
3. **City:** clicking or zooming into a settlement opens its **city view**: a small procedural plan of the
   town (streets, districts, walls, harbour, fields in its catchment), buildings drawn in the culture's
   architecture, crowds whose figures match its peoples' mix, notables at their seats, bonded dragons on
   their roosts. Dwarf holds and goblin warrens get a **cut-away** of the levels below.
4. **Close:** a character or dragon card with a full **portrait**, used by every inspector.

### 33.2 Unique architecture per culture
- Each culture gets an **architecture kit** rolled from its species, archetype and voice seed: roof shape
  (thatch cone, steep gable, dome, terrace, spire, tree-hall, rock-cut façade, palisade, mound), wall material,
  palette, ornaments (rune bands, carved beasts, banners, bone totems), plan (grid, ring, terraced, sprawl,
  vertical). Daughter cultures (§26 divergence) **inherit and mutate** the kit, so related peoples look related
  and drift apart over centuries.
- **Species defaults:** Elves build living tree-halls and white spires; Dwarves build rock-cut halls, great gates and
  stepped terraces; Humans build timber, then stone; Orcs build palisades, longhouses and trophy poles; Goblins
  build warren mounds, stilts and scrap towers; hybrids mix their parents' kits.
- **Architecture shows what a place knows.** Era sets the materials (mud and thatch, then dressed stone, timber
  frame and brick, then iron and glass, then electric light). Known techs and buildings add visible
  structures: granaries, forges and Great Forges, libraries and universities, printing houses, harbours with
  ocean hulls and ironclads, ballista towers, cannon bastions and star forts, railway stations, chimneys
  and smelters, telegraph lines, airship masts, temples in the faith's style, Dragon Calendar sundials and
  stones, Great Works (§25). **Losing a tech removes or ruins its structure**, so the Year 34 iron collapse is
  visible as cold forges.
- **Scars:** scorch from burnings, ash after eruptions, plague flags, rubble after sacks, ruins (§24) that
  weather over centuries.

### 33.3 Peoples, characters and dragons
- **Portraits** are procedural and unique per character: a species base (stature, ears, tusks, beard), a variant
  overlay (Dark Elf pallor, Deep Dwarf lamp-scars, War-Orc paint), culture palettes for skin, hair and cloth,
  clothing by era, role and wealth, House heraldry on the garment, age (greying and lines), scars and
  wounds, rider gear, mage marks (§21). Kin share features: children blend their parents' faces.
- **Figures:** small full-body figures in the city view and on the map (rulers, generals, riders, armies as
  banners, migrating columns, ships).
- **Dragons:** a sprite per species (§6.2), sized by age, with legendary marks and riders' saddles.
- **Heraldry:** every realm and House gets a procedural banner (field, division, charge from the culture's
  motifs), shown on the map, the city view, armies and portraits.

### 33.4 Advancements you can see
- When a realm gains a tech, its towns **build the matching structure** in the city view and its settlement icon
  on the map changes. A short, filterable **toast** links to the event ("Haranth raised the first printing
  house").
- An **Era map mode** and per-realm era badges. A **tech-tree view** per realm shows known, lost (greyed, with the
  year and reason), in records only, and researching.

### 33.5 The Codex: tabs for everything (extends §14.2)
- One sidebar with tabs: **World** (overview, graphs, Wager), **Realms**, **Settlements**, **Peoples &
  Cultures**, **Faiths**, **Houses & Characters**, **Dragons & Volcanoes**, **Knowledge & Tech**, **Magic**,
  **Heavens** (§32), **Chronicle**.
- Each tab is a sortable, searchable, filterable list, with alive and dead entries and small portraits,
  banners or architecture thumbnails, that opens the matching inspector. Inspectors get **back and forward
  history**, breadcrumbs and pinning. Global search covers everything.
- Inspectors are organised in sub-tabs (Overview, People, Knowledge, History, Relations) rather than one
  long scroll.

### 33.6 Approved additions (v0.7, user-approved)
| # | Addition | Milestone |
|---|---|---|
| A1 | **Time-lapse atlas:** replay the whole map over the centuries from the history snapshots, and export it as a GIF or video. | M8 |
| A2 | **Event scenes:** short animated scenes for the biggest moments (a city burning, the first forge-hatching, a supervolcano, a coronation, a sack, a schism). They play on importance-5 events, can be skipped, and can be replayed from the Chronicle. | M8 |
| A3 | **"As they see it" maps:** the map as one chosen culture knows it, with unknown lands blank, its own place names (§26), and its own map style. | M7v |
| A4 | **Family-tree viewer** with portraits, marriages between peoples, cadet branches, and each bloodline's dragons. | M8 |
| A5 | **Story threads:** the game spots ongoing stories (a House's rise and fall, a feud, a holy war, a dragon's grudge) and gives each its own timeline and follow button. | M8 |
| A6 | **Legends wiki export:** the whole run as browsable HTML pages, one per person, place, people, faith or dragon, with portraits, banners and maps. | M9b |
| A7 | **Accessibility:** UI scaling, a colour-blind palette for every map mode, reduced motion (§33.7), and keyboard navigation of the tabs. | M7v (basics), M9b |
| A8 | **Race balance sooner:** Orcs and Goblins outgrow everyone in most modes (Shared Cradle at Y1000: ~335k Orcs and Goblins, 98k Humans, <500 Elves). A first race-balance pass is brought forward to the end of M7, so the visuals show a fairer world. Per-mode targets (F10) stay in M9. | M7 |

### 33.7 Everything is animated (v0.7, user-approved)
The user's direction: **the whole world is animated, and every action and reaction has an animation.** Nothing
just changes state on the map without being shown happening.
- **How it works:** each frame the sim worker sends an **event stream** (chronicle entries plus lower-importance
  happenings: births, deaths, building, trade, marches). The renderer maps each event type to an **animation
  recipe** in `src/data/animations.json` (moddable) and plays it at the place where it happened. Animations
  are cosmetic only and never feed back into the sim, so determinism holds.
- **Always moving (ambient):** waves and shore foam, drifting clouds and their shadows, seasons sweeping across the
  map, smoke from hearths and forges, volcano glow, smoke and lava, dragons circling their lairs and hunting,
  ships under sail, caravans on roads, farmers in fields, crowds walking city streets, banners in the wind,
  torches at night (an optional day and night cycle).
- **Actions:** a town is founded (a column of settlers walks out and the first huts rise), it grows (buildings
  are raised piece by piece), it gains a tech (scaffolding, then the new building, with a glint), it loses one
  (the forge fire goes out and smoke stops), migration columns, voyages (ships cross the sea; a Seaworm
  rises and drags ships under), armies marching, battles (clashing banners and dust), sieges (engines,
  cannon smoke, breaches), sacks and massacres (fire and fleeing figures), borders sliding as land changes
  hands, plague (a sickly tint, closed gates, carts), conversion and schism (faith colour rippling or
  cracking across realms), coronations and successions (a crown or banner change), marriages, births of
  notables, deaths (a fading portrait, a funeral pyre or tomb), egg theft (a figure sneaking to a lair and
  fleeing), forge-hatching (the forge flares and a hatchling emerges), riders taking off and fighting in the
  air, dragon raids (a swoop, fire, the town burning), Burning Flights (the swarm, the scorch it leaves),
  eruptions and supervolcanoes (blast, ash spreading across the world, darkness), magic (§21, elemental
  effects), divine acts (§2.3, each power with its own effect) and events in the Heavens (§32).
- **Reactions:** people flee from raids and armies and come back afterwards, crowds cheer coronations and
  victories, mourn at funerals, riot in strife (§9.7), kneel at holy sites, and gather at the walls in a siege.
  Dragons roar when provoked and recoil when wounded. Portraits change expression with mood, grief, rage
  or triumph.
- **Speed-aware detail:** at slow speeds every animation plays. At high speeds they are merged (one swelling
  battle marker for a whole war, a fire pulse for a burning year), and importance 4–5 events always show.
  Pausing lets the scene in progress finish. A per-category animation filter and **reduced motion** (A7)
  are in the settings.
- **Performance budget:** pooled sprites and GPU particles, capped live animations scaled to zoom and what is
  on screen, 60 fps target on a mid-range laptop.

**Build order for §33:** A8 race balance (end of M7) → M7v: zoom levels, architecture kits, portraits, heraldry,
the animation engine with ambient and action animations, visible advancements, the Codex tabs, A3, A7 basics →
M8: event scenes (A2), time-lapse atlas (A1), family tree (A4), story threads (A5) → M9b: Legends wiki (A6),
full accessibility.

---

## 34. Saga Mode: following stories and Decisive Moments (v0.8, user-requested)
The user's direction: *important battles, and events that shape the world or involve important figures, are
not decided at once. The unseen god can influence even small events, and can focus on one or more stories:
a kingdom, a person, a series of events, a rivalry, anything worth watching.*

### 34.1 Sagas (what the god follows)
- A **saga** is a story the player pins. It can be any of: a **person** (and their life), a **House** or bloodline,
  a **realm** (a kingdom's rise and fall), a **people or culture**, a **dragon** (its grudges and hunts), a
  **rivalry** (two realms, Houses, persons, dragons or gods), a **war**, a **holy war or schism**, a **Great
  Work**, a **quest**, a **god or pantheon** (§32), or a **thread of events** (A5) the game found on its own.
- **Finding stories:** A5 story threads detect candidates as they form (a feud between two Houses, a usurper
  gathering men, a dragon that keeps raiding one town, a gifted child in a burning faith, a champion's quest)
  and offer them in a **"Stories worth watching"** list with a one-line hook ("Two brothers, one throne").
  Champions are pinned automatically. Any inspector has a **Follow as saga** button; two selected entities
  give **Follow their rivalry**.
- Several sagas can run at once. Each has a colour, a banner on the map, a **timeline** of its events (with
  portraits and scenes), its **stakes** ("if Gorm falls, House Ul ends"), and a short running summary in plain
  words. A saga ends when its story ends (a death, an extinction, a peace, a conquest) and is kept in the
  Legends page (§30) as a finished tale.

### 34.2 Focus (how it is watched)
- **Focus view:** pick a saga to put it in front: the camera follows it (this replaces the simple Watch), time
  slows to 1 year/s when its next event is near, its events play their full animation and scene (A2) even at
  high speed, and the Chronicle can be filtered to it. Other sagas keep running and flash when something
  happens to them.
- Unfocused sagas still raise their Decisive Moments (§34.3) if the player asks for it.

### 34.3 Decisive Moments (events wait for the god)
- **What becomes a Moment:** any event that would decide a saga, or any event of importance 4–5 that involves a
  notable figure, a capital, a legendary dragon or a god: battles and sieges, duels and assassinations,
  succession crises and coronations, an egg theft or forge-hatching attempt, a dragon raid on a followed town, a
  plague reaching a followed city, a witch trial, a quest's turning point, a Trial of Gods, a War in Heaven
  battle. Small events can be Moments too: the player sets, per saga, how fine-grained the stops are
  (**Decisive only** · **Every turning point** · **Everything that touches it**).
- **What happens:** instead of resolving at once, the sim **holds the event** and time pauses (or slows, by
  setting). A Moment card shows the scene being set: the sides, the people involved with portraits, what is at
  stake, and the **odds** of each outcome (e.g. *defenders hold 38% · city falls 52% · both armies break 10%*).
- **Nudges:** the god can tip the odds with cheap, contextual acts drawn from the power catalogue (§2.3), mostly
  Whispers and Blessings, each showing how it moves the odds before it is cast: a gust of wind, a sudden
  fog, a stumbling horse, a moment of courage or doubt, a misfired cannon, a dragon distracted by a herd, a
  sign in the sky, a fever breaking in the night. Bigger powers (smite, bless an army, earthquake) are offered
  too, at their normal cost. Nudges are acts like any other: seen ones build or cost belief, and false gods may
  claim them (§32.6).
- **Resolution:** **Let it unfold** resolves the Moment with the (nudged) odds and plays it out as an animated
  scene (A2), short or long by importance. Outcomes stay uncertain: a nudge shifts odds, it never scripts the
  result. The Oracle's Glimpse (§2.3) can preview a Moment's likely outcomes, at its usual cost.
- **Others' hands:** in False Idols and Mixed modes the gods of each side may nudge too. Their acts appear on the
  card ("Kraal, the Spear-Father, sends his crows"), and the god can answer them.
- **Pacing:** Moments never pile up: if several are pending, they queue by importance; at Max speed only sagas
  set to stop do so; an **auto-resolve** timer and **Resolve all** are in the settings. With Saga Mode off, the
  world runs as before.

### 34.4 Determinism and saves
- A held Moment's outcome is rolled from its own seeded stream (seed + Moment key), and each nudge is recorded in
  the intervention log with the year and Moment key, so the same seed + the same acts still replay the same
  history (§2.1, §30). Holding a Moment without nudging gives exactly the history the world would have had.

### 34.5 How it fits with everything else
- **Divine Ledger (§2.5):** champions and their quests are sagas from the start; quest turning points are Moments.
- **A2 event scenes** play every resolved Moment; **A5 story threads** are how sagas are found; **A1 atlas** can be
  filtered to one saga; **A4 family tree** opens from a House or bloodline saga; **A6 wiki** exports each saga
  as a chapter.
- **Wager (§2.2):** nudges count as acts for a Divine Hand wager (Whispers score as subtle); a Pure Watch wager
  can still follow sagas but not nudge.
- **Faction Mode (M10)** uses the same Moment cards for the player faction's own battles and crises.
- **Achievements:** *Kingmaker* (decide a succession with one Whisper), *Against All Odds* (a 10% Moment won),
  *The Long Watch* (follow one House for 1,000 years), *Hands Off* (a saga followed to its end without a nudge).

### 34.6 Build order
M8 phase 3 (with A2 and A5): the Moment system in the sim (held events for battles, sieges, successions, raids,
egg thefts, duels, plague arrival, quest turns), odds and nudges, the Saga list, Follow buttons, focus camera,
Moment cards and the saga timeline. M9: tuning of odds and the auto-detection of stories; M10 reuses the Moment
UI for Faction Mode.


## 35. Living designs, bestiaries, arms, afterlives and wars of the gods (v0.9, user-requested)
The user's direction (eight features): one design system for every living thing, assembled from a catalog of
1,000+ designs per body part; a weapons catalog by era with hundreds per era, fitted to race, culture, people and
character; mythical creatures, beasts, peoples and wonders placed by gods or born of the land; a bestiary of 100+
creatures, 100+ legends and 100+ beasts for every race, culture and religion; an afterlife for mortals by religion;
wars between gods that spill into the mortal world as religious wars, where the winning god's culture usually wins;
an animation for every event, big or small, with 10 variants each; and unique duel animations when legends or
renowned characters fight to the death while watched.

**How this fits the rest (decided here, liberties noted):**
- **Generated, not hand-listed.** Cultures and faiths are born during play (dozens per world), so "100+ per culture
  and per religion" cannot be a fixed list. Each catalog is **data + a seeded grammar**: hand-written parts per race,
  biome, domain and era (JSON, moddable, §30), composed deterministically per culture/faith from its seed, its
  people, its land, its gods and its history. Each race, culture and faith can produce well over 100 distinct
  entries of each kind; the Codex lists them. Same for the 1,000+ designs per body part: parametric parts
  (base shapes × proportions × details × materials × marks) whose combinations exceed 1,000 per slot.
- **True God mode** has no other gods (§32): there, creatures are placed only by the player (a Creation power) and
  by the land; god wars happen only in False Idols and Mixed; afterlives are believed in, and their effects come
  from belief, not from gods ruling them.
- **Canon (§0):** the video has only dragons and Seaworms. Mythical creatures are the user's own edit, so they are
  on by default, with a setup option **Mythic creatures: Off · Rare · Common** (default Rare) for a canon world.
- Everything below is **cosmetic or deterministic**: designs, weapons and animations never use the sim's random
  streams (they hash seeds), and the sim parts (creatures, afterlives, god wars, duels) use named streams, so worlds
  still replay exactly (§2.1).

### 35.1 One living design system (body-part assembly)
- A single **creature/person design** (`design.ts`, `data/anatomy.json`) drives portraits, figures, god sigils and
  forms, beasts, mythical creatures and dragons alike: a **body plan** (biped, quadruped, serpent, winged, many-limbed,
  amorphous, avian, aquatic, insectile, colossal) and **slots**: head/face, eyes/gaze, horns/crown/ears, mouth/beak/
  tusks, hair/mane/crest, torso/build, arms, legs, wings, tail, hide/skin (texture and pattern), markings, aura/
  light, adornment, and special traits (extra heads, eyes, flame, shadow, crystal, bone).
- Each slot has **1,000+ designs** (parametric shape families × proportion, detail, material and mark variants).
- An **assembly and coherence solver** picks parts that fit the subject's archetype (species, variant, role, age),
  its **domain** (a sea god gets fins and pearl, a war god scars and iron), its **environment** (biome, climate,
  underground) and its **lineage** (children resemble parents; gods resemble their pantheon's style; a people's
  creatures share its art motifs), then checks for clashes (no wings on a serpent plan without a fitting rule).
- The same design is stable for life (seeded by id) and changes with age, wounds, apotheosis and corruption.

### 35.2 Arms of every era
- A **weapons catalog** (`data/arms.json` + grammar) by **era I–VI** (stone · bronze · iron · steel · gunpowder ·
  industrial/lightning) and **arcane** (magic, dragon-bone, rider arms), with **hundreds per era**: families (blade,
  axe, spear/polearm, bow/sling, blunt, shield, siege, firearm, thrown, exotic), each fitted to **race** (size and
  hand: dwarven short hafts, ogre-kin mauls), **culture** (craft motifs, materials of its land), **people** (doctrine:
  horse archers, pike walls), and **character** (role, traits, rank: a general's sword, a champion's relic).
- A realm's armies carry what it knows (tech) and has (resources, dragon scale); famous weapons get names and
  histories (relics, heirlooms passed down Houses), are shown on portraits and figures, and add a little to duels.

### 35.3 Mythical creatures: placed by gods, born of the land
- **Divine placement:** gods (and the player, by a Creation power) set creatures, beasts, peoples or wonders in the
  world: a guardian at a holy site, a plague of beasts on an enemy, a chosen people, a sacred grove that heals.
- **Land-born:** creatures and phenomena arise from the land itself: deep forests, high peaks, swamps, ruins,
  volcano lands, dark years and old battlefields, by biome and history.
- Creatures have lairs and ranges, live, breed or are unique, hunt and are hunted, become legends, are worshipped
  or slain (heroes, quests, Moments), and are drawn with the design system (§35.1).

### 35.4 Bestiaries and legends (100+ each, per race, culture and religion)
- Every race, culture and faith has its **bestiary**: **creatures** (mythical, sapient or not), **legends**
  (tales of heroes, monsters and places) and **beasts** (natural animals as that people sees them), 100+ of each,
  generated from data and the world (§35 note on generation). Real creatures and real events in the world feed them:
  a dragon that burned a town becomes a monster of legend, a slain creature a hero-tale.
- Codex tab **Bestiary** (by race / culture / faith; real ones in the world are marked).

### 35.5 Afterlives
- Each faith has an **afterlife** drawn from its style and stances (§32): a hall of the brave, a weighing of hearts,
  a rebirth, a quiet underworld, the ancestors' land, the dragon's fire, nothing at all.
- Dead mortals go to the afterlife of their faith (by deeds and rules: the brave, the pious, the damned). The
  Heavens view shows the afterlives and their numbers; famous dead can be seen there.
- **Consequences:** belief in a glorious death raises courage in war; a judged afterlife raises piety and empathy;
  rebirth faiths fear death less; ancestor faiths keep Houses and records; the dead can return as ghosts, saints or
  revenants (rare); in False Idols/Mixed, the god who rules an afterlife gains belief from its dead.

### 35.6 Wars of the gods, and their spillover
- Gods of different pantheons (or rivals within one) go to **war in the Heavens** over worshippers, holy sites,
  domains and insults, in addition to the usurper's War in Heaven (§32).
- **Spillover:** a war in the Heavens raises tension between their faiths and can start **holy wars** between the
  mortal realms; omens, plagues and portents fall on their lands.
- **Victory momentum:** battles in the Heavens are Moments (§34) and the winner tips the odds of its faith's mortal
  battles and sieges (the god's hand on the card, §34.3): the winning god's culture usually, but not always, wins.
  The player can nudge both wars.

### 35.7 Every event animated, 10 variants each
- Every event type, big or small, has an animation recipe (§33.7) with **10 variants** (different motion, framing,
  particles, colour and sound cue), picked by a hash of the event, so repeats look different. Data-driven
  (`animations.json` variants), cosmetic, speed-aware and reduced-motion aware.

### 35.8 Death duels, watched
- **Duels** are a sim event and a Decisive Moment (§34): champions before a battle, rival claimants, a hero against
  a legendary dragon or creature, a feud's end, a trial by combat. Odds come from traits, weapons (§35.2),
  wounds, blessings and age.
- When a duel involves legends or two renowned characters and is **watched** (followed in a saga, in focus, or the
  camera is on it), it plays a **unique duel scene**: the two designs face each other with their weapons, an
  exchange of blows paced by the odds, a turning point (nudges show here), and a finishing sequence and outcome.

### 35.9 Build order
M8e (after A2 scenes): duels as Moments with the duel scene; god wars with spillover and momentum; afterlives.
M8f: the design system and anatomy catalog, portraits and god forms rebuilt on it; arms catalog. M8g: mythical
creatures (placement, life, Moments) and the Bestiary with generated legends. M8h: animation variants (10 per
event) across all recipes.

## 36. Variety engines and the cosmetic catalog (v1.0, user-requested)
*Goal: one playthrough is never like another, at any length or age, and no character looks like another.*

### 36.1 Principles
- Cosmetic richness draws from **its own seeded streams** (`hashSeed(kind, seed, id)`), never the sim's, so adding
  variety never changes history; everything stays data-driven for mods (§30).

### 36.2 Creatures
- 100 known archetypes, 149 beasts. Each world also **invents 44 creature kinds of its own** (4 per kind of land)
  from a grammar of bases, regional adjectives, traits and habits, so its bestiary is never seen again.

### 36.3 Arms
- 147 weapon kinds over six eras; 12 materials per era; 16 makes per people; 70 finishes; 8 qualities.
- Each **culture's armoury**: smithing schools named in its tongue, a motif, a **signature weapon per era** and
  favoured materials. Elites carry the signature arms 55% of the time; rulers and champions carry the best.
- Heirlooms: 60 × 60 names, old Houses name theirs in their own tongue. Arcane arms by element × form × material;
  mages of rank 3+ carry a named one.

### 36.4 Looks
- The **look code**: an affine permutation of [0, P) (P = product of the slot counts, ~917 billion) with constants
  from the world's seed; its mixed-radix digits are the look (hair style and tint, beard or ornament, eyes, nose,
  mouth, brows, ear-wear, markings, jewelry, eye colour). A permutation never maps two ids to one look, so no two
  people of a world share one (`npm run looks` checks it). Face shape and skin still come from the parents.
- Dwarf women are bearded (braided). Culture war gear: 10 helms, 8 harnesses, 6 pauldrons, 8 crowns, 6 metals (metal
  rises with the era). Generals, champions and heirs wear the realm's tabard and its arms; the carried weapon is
  drawn over the shoulder in its material, with its element's glow.

### 36.5 The Catalog
- A panel (Y) with the world's faces, each culture's armoury (a warrior and a sovereign drawn, signature arms by
  age, metals), all creatures (this world's own marked) and the counts.

## 37. The live sandbox (v1.0, user-requested)
*Plays and feels like a live god-sandbox, with our own art and UI: everything already built stays.*

### 37.1 Live layer
- Pixel-art units on the map: villagers and workers around towns (zoom ≥ 1.05), rulers and notables with name
  labels, soldiers that clash at war fronts, creatures and dragons (zoom ≥ 0.7). Up to 1,400 units; clicking one
  opens its card; the cursor shows what can be clicked.

### 37.2 Zoom
- Smooth eased wheel zoom up to 7×, anchored on the cursor; terrain turns crisp when close.

### 37.3 God bar
- Bottom bar of categories (Life, Nature, Dragons, Wrath, Realms, Heroes; `godbar.json`; and since §41.4 Hearts,
  Beasts, Skies and Hand from `lifepowers.json`). Pick a power, then click
  the world: it resolves to the nearest town, the realm or faith there, the ruler, the nearest volcano or dragon.
  It stays in hand until Esc or right-click; in Sandbox worlds dragging paints with it.

### 37.6 Title screen
- Animated title over the drifting world: New world (setup), Quick start (random world as a god), Learn to play,
  Load a save. Type: Cinzel for titles, Inter for UI.

## 38. Art variety (v1.1, user-requested)
*Goal: things never look the same within one world.* Every look below comes from cosmetic seeds only (their own
PRNG streams or hashes), so history is unchanged. Where the count of a thing is small enough, it is **dealt
one-to-one**: `uniqueDigits(id, world, salt, radices)` is a permutation of the id space by the world seed, read
off as mixed-radix digits, so two different ids can never share every digit (`src/sim/variety.ts`).

### 38.1 Living things
| Thing | Axes (values) | Looks |
|---|---|---|
| Map people (12×18 px, two walk frames) | skin 32 × undertone 4 × hair 48 × hair style 10 × beard 4 × build 3 × outfit 8 × dye 64 × dye 64 × pattern 8 × headwear 10 × carried item 8; roles add realm colours, culture helms, shields, era weapons | ~10¹³ |
| Mounts (never drawn before) | horse, war wolf, great elk, cave lizard, mountain ram, mammoth; coat, markings, mane, barding | thousands per kind |
| Creatures | 10 body plans, parametric limbs, colours, patterns, horns, eyes, size from danger | ~10⁶ |
| Dragons | species colour family plus body, wing membrane style, horns, spines, belly and marks | ~10⁵ |
| Event crowds | 30–60 people; build 5 × height 7 × garb 6 × headgear 11 × held item 11 × stance 5 × rim 4 | ~500k |
| Portrait colours | skin: 32 steps per race × 4 undertones; hair: 48 shades; gear: crest 64 × trim 64 × rank 5 × cape 6 | |
| Culture war gear | helm × body × pauldron × crown × detail × finish, dealt one-to-one per culture; metal by era | no two cultures share a set |
| Creature designs | colours 30 (each design tinted), materials 30, marks 20, details 16, size ±10% per part | |

### 38.2 Buildings
Each culture deals itself, one-to-one, a window shape (7), door (6), roof ridge (5), wall finish (6: timber frame,
brick, stone, painted band, plinth), roof finish (5: shingle, thatch, tile, slate) and shutter dye (64). Daughter
cultures keep most of their parent's style. Roof and wall colours drift per culture. Each house then varies its own
paint and weathering, window count, shutters or flower boxes, a hanging sign, and where its door sits.

### 38.3 Great Works
Each work gets: stone drift 12 × plinth or steps 6 × flanking guardians 7 (statues, obelisks, lions, wing posts,
standing stones, fire columns) × banners 6 × banner dye 64 × gilding 5 × lights 5 × overgrowth 4, ≈ 1.6M.

### 38.4 Terrain
Glyph placement is seeded by the world, so the same tile in two worlds is drawn differently. The world picks its
rock colour, its favoured peak form and its favoured hill form.
- Mountains: 1–3 peaks; 6 profiles (cone, jagged, flat-topped, leaning crag, saw, needle); snow caps; gullies.
- Hills: 5 hands (arc, double arc, mound, rocky mound, tufted).
- Trees: 10 kinds (conifer, tiered fir, bare, poplar, oak cluster, birch, palm, willow, acacia, round), chosen by
  climate and tinted each.
- Plains: lone trees, stones, flowers in 5 colours, grass.
- Tundra: boulders and stunted pines.
- Swamp: reeds, bulrushes, pools.
- Desert: dunes, cacti, mesas.

### 38.5 Volcanoes
One-to-one per volcano: profile 18 (6 shapes × 3 widths) × rock 10 × crater 5 × flank light 4 × scars 5 × lava
streams 4 × skirt 4 (ash, snow cap, boulders).

### 38.6 Ships, wagons, banners
Drawn on demand and kept.
- **Ships:** hull colour 8 × hull 5 (cog, longship, galley, junk, caravel) × sail 5 × sail colour 12 × masts 1–3 ×
  fitting 6 (oars, shields, pennant, figurehead, lantern) = 43,200.
- **Wagons:** cover 12 × body 6 × wheels 4 × load 4 × draught beast 3 = 3,456.
- **Banners:** cut 8 × finial 5 × device 6, tinted by the realm.
- Each realm sails and drives its own eight builds of each.

### 38.7 Event animations
The 10 moods of §35.7 remain. On top of them, each event takes one step on every axis in
`animations.json → axes`: tempo 5 × scale 5 × hue 9 × density 5 × echo 3 × frame 4, so ~270k plays per event kind.
Reduced motion keeps the plain mood.

### 38.8 Event glyphs
- 40 glyphs: the 19 before, plus bones, grave, circlet, throne, comet, moon, flame, wave, shield, bow, key, ship,
  wheat, coin, mountain, wing, fang, rune, hand, bell and gate.
- Each glyph has **kin** that an event may show instead (skull → bones, grave).
- Each is drawn in one of 6 frames (disc, shield, lozenge, hexagon, tablet, seal) and 4 inks (plain, gilt edge,
  double rule, dotted).

### 38.9 Heraldry
- Tinctures 16 × divisions 22 × charges 44 × count 1–3 × chief (plain or charged) × border, giving millions of arms.
- Seeded per world (`setHeraldryWorld`).
- Realms draw from their own seed space, apart from Houses.

## 39. The hundred possible peoples (v1.2, user-requested)
*Request: "Add 100 more possible races, with the same quality and depth as the current races, but unique and
based on other fantasy media."* Each new people is an **original** take on a widely shared archetype from
fantasy, myth and folklore (centaurs, kitsune, gargoyles, mandrakes, djinn…). None copies a named, trademarked
or copyrighted creation: names, gods, voices and lore are generated or written fresh.

### 39.1 What each people has (as deep as the classic five)
All of it is data (`src/data/species.json`, `pool: true`; one sub-variant each in `variants.json`), built by
`scripts/races/build.py` from the hand-written sheets `scripts/races/part1–4.py`. The build validates every entry.
| Part | Content |
|---|---|
| Biology | r (growth), lifespan, maturity, fertility, generation, plague resistance, density, by one of 6 life tables (brief, short, mortal, long-lived, elder, ageless) with per-people overrides |
| Land | biome affinities from up to 3 homelands (1.35 / 1.2 / 1.05), underground and sea dwellers, volcano aversion |
| Mind | trait deltas on the 8 traits; tech-line bonuses (research profile); fracture and kin-feud brakes |
| Society | one of 20 polity types (faction and tribe forms, government names, diffusion, fracture, knowledge medium) |
| Culture | a voice (onsets, vowels, codas, place suffixes and House tails, so names sound their own); 5 gods; faith bias towards dragons; 3 musical modes; 5 favoured heraldic charges; map paper, ink and name |
| Look | height; a skin ramp of 2–6 anchors; 1–4 features from 76 (horns, antlers, snout, beak, trunk, fur, scales, bark, stone, wings, four arms, a horse's or a serpent's body, leaf, flame or water hair, one eye or many…); ears; who grows beards |
| Story | a sub-variant with its own condition (forest, mountain, coast, volcano, iron discipline, event…) and effects; a Wreck founding (homeland kind, why it fell, faith, scripture); a native starting tech |

### 39.2 How they enter a world
- **Drawn by the seed (default):** every world holds the classic peoples plus **4** of the hundred, drawn by the
  world seed (`worldPeoples`, its own PRNG stream). The setup screen's *Possible peoples* row sets how many
  (None, 2, 4, 8, 16, 32).
- **Chosen:** *Choose them yourself* lists all hundred (with a filter); picking any replaces the random draw.
- **As founders:** the Wreck's *More peoples…* list makes any of them the survivors. The survivor count follows
  their breeding (60–200; at least 90 for the slowest), with media, techs and books from their data.
- **As a ruler:** in Faction Mode you can lead any chosen people. *Place people* (Creation) can set any of them down.

### 39.3 Liberties and balance
- Slow breeders (ageless and elder) collapsed as Wreck founders. Fixes: r is at least 0.007 (like Elves) and
  density at least 0.9 for r < 0.01; every people holds a shore at ≥ 0.85 coast affinity (the Wreck lands on
  one). Founder test (200 years, every people, seed 7): all 100 survive; the smallest is Clayborn at 253.
- Portraits draw their features in layers (behind the body, ears, over the skin, on the head, the lower face,
  `src/render/raceFeatures.ts`). Map sprites draw them in pixels. Heights, skins, music, arms, map paper and the
  map legend all read the data, so a mod can add a people without code.

### 39.4 The hundred
| People | Archetype | Lifespan | Homes | Features | Variant |
|---|---|---|---|---|---|
| Hearthlings | the small, home-loving hill folk of many fantasy shires | 110–200 | Plains, Hills | curls, bigfeet | Riverwards |
| Gnomes | the clever burrowing tinkers of folklore and fantasy | 220–400 | Hills, Forest | bignose | Deep Tinkers |
| Centaurs | the horse-bodied archers and star-readers of Greek myth | 55–85 | Plains, Hills | horsebody | Steppe Lancers |
| Minotaurs | the bull-headed labyrinth builders of Greek myth | 55–85 | Hills, Mountains | bullhorns, snout, fur | Labyrinth-Born |
| Satyrs | the goat-legged revellers and pipers of Greek myth | 55–85 | Forest, Hills | smallhorns, goatlegs | Maenad Kin |
| Dryads | the tree-bound nymphs of Greek myth and woodland fantasy | 450–850 | Forest, Deep forest | bark, leafhair | Thornbound |
| Merfolk | the sea-people of countless legends | 110–200 | Coast, Plains | fins, scales, gills | Abyssals |
| Nagas | the serpent-bodied guardians of South and Southeast Asian myth | 220–400 | Swamp, Desert | scales, serpentbody, hood | Royal Nagas |
| Lizardfolk | the cold-blooded marsh hunters of sword-and-sorcery | 40–60 | Swamp, Coast | scales, snout, tail | Swamp Kings |
| Kobolds | the small, dragon-adoring tunnel folk of German folklore and fantasy | 25–40 | Hills, Mountains | scales, snout, smallhorns, tail | Dragon-Sworn |
| Gnolls | the hyena-headed raiders of fantasy wastelands | 40–60 | Desert, Plains | snout, fur, spots | Pack Lords |
| Catfolk | the feline wanderers and traders of many fantasy worlds | 55–85 | Forest, Plains | catears, fur, tail | Wayfarers |
| Ratkin | the teeming rat-folk of dark fantasy sewers | 25–40 | Swamp, Plains | snout, fur, tail, whiskers | Plague Priests |
| Tengu | the crow-faced mountain swordsmen of Japanese folklore | 110–200 | Mountains, Forest | beak, feathers, wings | Daitengu |
| Kitsune | the shape-shifting fox spirits of East Asian folklore | 450–850 | Forest, Hills | foxears, tail, glow | Nine-Tails |
| Harpies | the winged storm-snatchers of Greek myth | 40–60 | Mountains, Coast | wings, feathers, talons | Storm Harpies |
| Garudas | the eagle-folk of Hindu and Buddhist myth, foes of serpents | 110–200 | Mountains, Hills | beak, feathers, wings | Suparna |
| Jotnar | the frost giants of Norse myth | 220–400 | Tundra, Mountains | frost | Hrimthursar |
| Woodwoses | the hairy wild folk of medieval European forests | 55–85 | Deep forest, Forest | fur | Green Men |
| Trolls | the regenerating hill and cave trolls of Scandinavian folklore | 110–200 | Mountains, Hills | tusks, bignose, stone | Stone Trolls |
| Yetis | the shaggy snow-dwellers of Himalayan legend | 110–200 | Tundra, Mountains | fur | Avalanche-Born |
| Selkies | the seal-skinned shore folk of Celtic and Norse folklore | 55–85 | Coast, Tundra | sealskin | Roane |
| Mirekin | the frog-folk of fantasy marshes | 25–40 | Swamp, Coast | bigeyes | Poison-Skins |
| Shellbacks | the slow, wise turtle-folk of fantasy shores | 450–850 | Coast, Swamp | shell, beak | Elder Shells |
| Mantids | the praying-mantis warrior-philosophers of desert fantasy | 40–60 | Desert, Plains | mandibles, antennae, fourarms, chitin | Spire Duellists |
| Hivekin | the ant-like hive peoples of fantasy and science fantasy | 25–40 | Plains, Desert | antennae, mandibles, chitin | Soldier Castes |
| Apiarines | the bee-folk of meadow fantasy | 40–60 | Plains, Forest | antennae, wings, stripes | Honeylords |
| Mothkin | the gentle, lamp-loving moth-folk of dreamlike fantasy | 40–60 | Forest, Deep forest | antennae, wings, fur | Lamplighters |
| Spinnerkin | the many-eyed spider-folk of underground fantasy | 55–85 | Deep forest, Hills | manyeyes, fourarms | Fate-Weavers |
| Sporelings | the mushroom folk of underground and fairy fantasy | 40–60 | Swamp, Deep forest | cap | Sovereign Caps |
| Bloomkin | the flower-people of fairy-tale gardens | 55–85 | Plains, Forest | petals | Thornroses |
| Graniteborn | the living-stone folk of elemental fantasy | 450–850 | Mountains, Hills | stone | Basalt-Born |
| Clayborn | the golem-folk and animated statues of myth and fantasy | 450–850 | Plains, Hills | cracks, glow | Glazed Ones |
| Emberkin | the fire-touched folk of elemental fantasy | 55–85 | Volcanic, Desert | flamehair, glow | Flamebound |
| Rimeborn | the ice-touched folk of elemental fantasy | 110–200 | Tundra, Mountains | frost, crystals | Aurorans |
| Windborn | the air-touched sky folk of elemental fantasy | 55–85 | Mountains, Hills | windhair | Storm-Callers |
| Undines | the water spirits of Renaissance alchemy and folklore | 110–200 | Coast, Swamp | translucent, waterhair | Mere-Queens |
| Gloamkin | the shadow-folk of twilight fantasy | 110–200 | Deep forest, Hills | glow | Umbral Kin |
| Dawnborn | the heaven-touched folk of celestial fantasy | 110–200 | Plains, Hills | halo, glow | Seraphic Kin |
| Ashborn | the horned, fiend-touched outcasts of dark fantasy | 55–85 | Volcanic, Desert | horns, tail, glow | Pactbound |
| Nightbloods | the pale, undying blood-drinkers of gothic folklore | 450–850 | Deep forest, Hills | fangs, glow | Elder Blood |
| Wolfkin | the moon-bound wolf-folk and werewolves of European legend | 55–85 | Forest, Tundra | snout, fur, wolfears, tail | Moonbound |
| Bearkin | the great bear-folk of northern legend | 55–85 | Forest, Tundra | snout, fur, roundears | Cave-Lords |
| Tuskar | the boar-folk of forest fantasy | 40–60 | Forest, Plains | snout, tusks, fur | Razorbacks |
| Harefolk | the quick, long-eared hare and rabbit folk of fable | 25–40 | Plains, Hills | longears, fur | Jackrunners |
| Owlkin | the wise night-scholar owl-folk of fable and fantasy | 110–200 | Deep forest, Forest | beak, feathers, bigeyes | Parliaments |
| Ravenfolk | the trickster raven-folk of Norse and Pacific Northwest legend | 55–85 | Tundra, Forest | beak, feathers | Omen-Speakers |
| Shellclaw | the crab-folk of coastal fantasy | 40–60 | Coast, Swamp | chitin, claws | Ironshells |
| Inkfolk | the clever octopus-folk of deep-sea fantasy | 40–60 | Coast, Plains | tentacles, bigeyes | Abyssal Minds |
| Reefjaw | the shark-toothed sea raiders of fantasy oceans | 40–60 | Coast, Plains | fins, gills, fangs | Hammer-Heads |
| Otterkin | the playful river otter-folk of animal fable | 40–60 | Coast, Forest | snout, fur, whiskers, tail | Sea-Otters |
| Brockfolk | the stubborn badger-folk of animal fable | 55–85 | Hills, Forest | snout, fur, stripes | Old Setts |
| Molekin | the near-blind deep diggers of animal fable | 40–60 | Plains, Hills | snout, fur, smalleyes | Deep Galleries |
| Batkin | the cave-dwelling bat-folk of dark fantasy | 55–85 | Hills, Mountains | batears, wings, fur | Echo-Singers |
| Mammothkin | the trunked, tusked giant herd-folk of ice-age fantasy | 220–400 | Tundra, Plains | trunk, tusks, fur | Woolly Elders |
| Rhinokin | the armoured, horned savanna folk of fantasy plains | 55–85 | Plains, Desert | nosehorn, snout | Ironhides |
| Highhorns | the ram-horned mountain folk of alpine fantasy | 55–85 | Mountains, Hills | ramhorns, fur | Peak-Rams |
| Hartfolk | the antlered deer-folk of woodland myth | 55–85 | Forest, Deep forest | antlers, deerears | White Harts |
| Pridekin | the lion-maned savanna nobles of fantasy | 55–85 | Plains, Desert | mane, snout, catears | Golden Manes |
| Rakshans | the tiger-headed shape-shifting lords of Hindu and Buddhist myth | 220–400 | Deep forest, Forest | snout, fur, stripes, catears | Maharakshans |
| Vanaras | the monkey-folk heroes of the Ramayana and Asian myth | 55–85 | Forest, Deep forest | fur, tail, monkeyface | Wind-Sons |
| Marshjaw | the crocodile-folk of river and swamp myth | 110–200 | Coast, Swamp | snout, scales, tail | Jaw-Kings |
| Drakebloods | the dragon-descended warrior peoples of high fantasy | 55–85 | Volcanic, Mountains | scales, snout, horns, tail | Wyrm-Kin |
| Pixies | the tiny winged fairy-folk of British folklore | 110–200 | Forest, Deep forest | wings, glow | Unseelie |
| Brownies | the helpful little house-spirits of Scottish folklore | 110–200 | Plains, Hills | bignose | Hobs |
| Djinn | the smokeless-fire spirits of Arabian folklore | 450–850 | Desert, Volcanic | smoketail, glow | Marid Kin |
| Sphinxkin | the riddling lion-winged guardians of Egyptian and Greek myth | 450–850 | Desert, Hills | mane, wings, catears | Androsphinxes |
| Jackalfolk | the jackal-headed tomb-keepers of Egyptian myth | 55–85 | Desert, Plains | snout, jackalears | Weighers |
| Scarabkin | the beetle-folk of desert and Egyptian fantasy | 40–60 | Desert, Plains | chitin, antennae, shine | Jewelbacks |
| Cyclopes | the one-eyed giant smiths of Greek myth | 220–400 | Hills, Volcanic | cyclops | Thunder-Smiths |
| Gorgonae | the snake-haired, stone-gazed people of Greek myth | 110–200 | Hills, Volcanic | snakehair, scales, glow | Stone-Gazers |
| Sirens | the luring sea-singers of Greek myth | 110–200 | Coast, Hills | wings, feathers | Deep Choirs |
| Oni | the horned ogre-folk of Japanese folklore | 110–200 | Mountains, Hills | horns, tusks | Thunder Oni |
| Kappa | the beaked river imps of Japanese folklore | 55–85 | Coast, Swamp | beak, shell, dishhead | Elder Kappa |
| Tanuki | the jolly, shape-shifting raccoon-dogs of Japanese folklore | 55–85 | Forest, Hills | snout, fur, mask, roundears | Bake-danuki |
| Huldrafolk | the hidden folk of Scandinavian legend, fair from the front and hollow behind | 220–400 | Forest, Hills | cowtail | Underfolk |
| Gargoyles | the winged stone sentinels of medieval cathedrals | 450–850 | Mountains, Hills | stone, wings, horns | Grotesques |
| Gremlins | the mischievous machine-wreckers of 20th-century folklore | 25–40 | Hills, Plains | batears, bigeyes | Wreckers |
| Imps | the small horned, winged tricksters of medieval folklore | 40–60 | Volcanic, Hills | smallhorns, wings, tail | Familiars |
| Mirrorfolk | the faceless changelings of European folklore | 55–85 | Plains, Forest | blankface | True Faces |
| Mandrakes | the screaming root-people of medieval herbals | 40–60 | Plains, Swamp | bark, leafhair | Shriekroots |
| Gelkin | the shapeless, translucent ooze-folk of dungeon fantasy | 40–60 | Swamp, Deep forest | translucent, glow | Prism Gels |
| Shardkin | the crystalline folk of gem-studded fantasy | 450–850 | Mountains, Volcanic | crystals, glow | Resonants |
| Duneborn | the veiled desert nomads of sword-and-sandal fantasy | 55–85 | Desert, Plains | veil | Sand-Riders |
| Starborn | the star-fallen sky people of cosmic fantasy | 220–400 | Mountains, Tundra | starspeckle, glow | Comet-Touched |
| Stridekin | the long-legged flightless runner-birds of plains fantasy | 40–60 | Plains, Desert | beak, feathers | Thunder-Runners |
| Rookfolk | the penguin-folk of icy shores | 40–60 | Coast, Tundra | beak, feathers, whitebelly | Emperor Rooks |
| Walruskin | the tusked, whiskered sea-giants of polar fantasy | 55–85 | Coast, Tundra | tusks, whiskers | Bull Tusks |
| Quillkin | the hedgehog and porcupine folk of hedgerow fable | 40–60 | Plains, Forest | snout, quills | Spinebacks |
| Damwrights | the beaver-folk builders of animal fable | 55–85 | Coast, Forest | snout, fur, buckteeth, tail | Master Wrights |
| Fomorians | the misshapen sea-giants of Irish myth | 110–200 | Coast, Tundra | tusks, cyclops | Balor's Kin |
| Cogborn | the clockwork people of steampunk-touched fantasy | 450–850 | Plains, Hills | metal, glow | Overwound |
| Oakhearts | the slow, walking tree-giants of woodland fantasy | 450–850 | Deep forest, Forest | bark, leafhair | Elder Oaks |
| Shiftscales | the colour-changing chameleon-folk of jungle fantasy | 40–60 | Deep forest, Forest | scales, bigeyes, tail | Unseen |
| Dromekin | the patient camel-folk of desert fantasy | 55–85 | Desert, Plains | snout, fur | Salt-Lords |
| Wadekin | the stilt-legged heron and crane folk of marsh fable | 55–85 | Swamp, Coast | beak, feathers | Ibis Sages |
| Wraithkin | the pale, half-departed ghost-folk of gothic and Celtic legend | 220–400 | Tundra, Swamp | translucent, glow | Banshee-Kin |
| Saguarin | the cactus-folk of desert fantasy | 110–200 | Desert, Hills | spines, flower | Old Spines |
| Lamassu | the winged, human-faced bull guardians of Mesopotamian myth | 450–850 | Plains, Desert | wings, bullhorns | Shedu |
| Coatls | the feathered-serpent folk of Mesoamerican myth | 220–400 | Deep forest, Forest | feathers, scales, serpentbody | Sky-Plumes |

## 40. Full screen and tooltips (v1.2, user-requested)
### 40.1 Its own tab, full screen by default
*Request: "the game runs in its own browser/tab so it can take up the whole screen automatically as a default."*
- Browsers only allow full screen after a click or key press. So by default the **first click anywhere** (usually
  on the title screen) enters full screen. Settings → *Full screen on start* turns this off. The ⛶ button in the
  top bar and the **F** key toggle it. Leaving with Esc is respected for the rest of the visit.
- **Its own tab:** a GitHub Pages workflow (`.github/workflows/pages.yml`) publishes the game as a standalone site
  on every push to main (enable it once: Settings → Pages → Source: GitHub Actions). A web manifest
  (`display: fullscreen`) lets it be installed as an app that opens full screen.
- Inside a page that embeds it and forbids full screen, the ⛶ button opens the game in a tab of its own.

### 40.2 Tooltips on every control
*Request: "a tooltip which pops up explaining what a button does when the cursor hovers over it."*
- One shared tooltip (`src/ui/tooltip.ts`) appears after 0.35 s of hovering and follows the cursor. Keyboard
  focus shows it too. Its text comes from `data-tip`, else `title` (moved over so the browser's own tooltip
  does not double it), else `aria-label`, else a table by id, input name or button text.
- Settings → *Tooltips* turns them off.
- A Playwright scan of the title screen, the game, every opened menu, the Codex, the inspector and the setup
  screen finds no button, chip, select, slider or toggle without an explanation.

## 41. Time, living encounters and an almighty god (v1.3, user-requested)
*Request: "1 second shouldn't be one year, it should be more like 1 day, with 365 seconds in a year. Creatures and
living things should have MUCH MORE interaction with the environment and each other; they always notice each other
and decide what to do, like real life; 100,000s of outcomes. Remove faith points: the player is an almighty god.
Expand the options in the bar below."*

### 41.1 The day clock
- Speeds: **Day** (default: 1 day a second, a year in 365 s), Week, Month, Year, 10y, 100y, Max; keys 1–7.
- The sim still steps **one year per tick** (§13 is unchanged, so worlds stay deterministic and replay exactly).
  The worker keeps the fraction of the year that has passed and reports it as a `clock` message (year, day). The
  top bar reads "Year 12 · Thaw, day 41" at day-scale speeds; twelve named seasons.
- The live layer runs on the clock: its seasons and weather follow the day, and it pauses with the game.

### 41.2 Living encounters (`src/sim/encounters.ts`, `src/data/encounters.json`)
- **Everyone notices everyone.** Four times a second each free being on screen looks for the nearest other in sight
  (a person 0.4 tiles, a beast 0.45, a creature 0.8, a dragon 1.4). If there is one, they meet: both show "❗",
  then what they do. A pair rests 6–12 s before meeting again. A being alone does a solitary act (§41.3).
- **Every being has a mind** (`src/render/life.ts`): name, kind, people, realm, faith, role (child, trader, priest,
  smith, hunter, soldier, ruler…), stage of life, sex, the eight traits (from the sim for notables), needs (hunger,
  fatigue, fear, loneliness, greed, grief, mood, health, hurt) and a memory of everyone it has met (bond −1..1,
  times met). Minds persist while the page is open, so feuds and friendships carry on.
- **One meeting** = intent (87: greet, gossip, trade, court, quarrel, rob, preach, heal, teach, tame, hunt, stalk,
  roar, carry off…) × manner (16) × response (23: welcome, laugh, haggle, refuse, flee, fight back, call for help,
  betray…) × outcome (5, from disaster to triumph). Each is weighted by an exponent of the features of the two
  beings and the place: traits of both, needs, bond and history, kin, same realm, at war, same faith, roles,
  species, sex, power ratio, place (town, market, fields, forest, mountain, coast, swamp, desert, battlefield…),
  weather and season. The outcome is a contest of the actor's trait against the target's, with manner, response
  and power. Effects change both minds (bond, mood, fear, hunger, hurt…) and what the units do next: flee,
  fight with clashes, chase, walk together, stand facing, die, be carried off, be tamed.
- **Space:** 389 allowed intent–response pairs × 16 manners × 5 outcomes = **31,120 behaviours**; with the
  places, weathers, seasons and kinds of being, **8.2 million situations**; each is told in its own sentence. A
  test of 4,000 random meetings gave 3,979 different combinations.
- Rulers, heroes, creatures and dragons live and die in the sim, so on screen they are only wounded or driven off;
  common folk can die or be carried off, and are replaced after a while.
- **Life nearby** feed (bottom right when zoomed in, **L** toggles): the last meetings in words, All or Notable;
  click one to look there.
- Cosmetic, like the rest of the live layer (§37): it does not change the history, so the sim stays deterministic.

### 41.3 Solitary acts and the land
- 25 acts with the environment, chosen by needs, kind, place, weather and season: forage, fish, chop, mine, till,
  drink, shelter from rain, gather herbs, rest, pray, sing, mend, play in snow, swim, bask, dig, roost, graze,
  scavenge, howl, hunt game, patrol, study, brood, fly. Each changes the needs (food, rest, mood…).

### 41.4 An almighty god, and a bigger god bar
- **Divine Favor removed** (overrides §2.3–§2.4): every power is always available (only the count of champions is
  bounded). No meter, costs, income or "forgotten" limit; the Oracle's Glimpse and nudges on Moments are free.
  Belief, cults and the faiths' view of the god remain and shape history. Wager: Divine Hand is any wager
  where powers were used.
- **12 new world powers** (recorded and replayed like the rest): Fertile years, Barren years, Rain of plenty,
  Drought, Wildfire, Raise the walls, Crumble the walls, Calm the streets, Stir the streets, Vein of gold,
  Great hunt, Sanctify.
- **4 new categories, 45 touches on the living folk** (`src/data/lifepowers.json`, built by
  `scripts/encounters/lifepowers.py`; moddable): each falls on the beings within a few tiles of the click, can
  change their needs at once, move them (scatter, gather, stillness), strike one down, summon beings (a wild herd,
  a wolf pack, travellers, pilgrims), and for a while keep a mark on the place: its weather, and how meetings
  there lean (a weight on intents or tones). The place shows a faint ring with its rain, snow or storm.
  - **Hearts:** Cross Paths, Kindle Friendship, Sow Rivalry, Stir Love, Spark Trade, Loosen Tongues, Stir Faith,
    Share Wisdom, Festival, Make Peace, Stir a Brawl, Temptation, Charity, Sorrow, Call to Arms, Wanderlust.
  - **Beasts:** Calm the Wild, Enrage the Wild, Bond of Beast and Folk, Call the Hunt, Summon a Herd, Summon a
    Pack, Mating Season, Stampede, Lean Times, Lull to Sleep.
  - **Skies:** Rain, Storm, Snowfall, Heatwave, Fog, Clear Skies, Rainbow, Eclipse, Sky Lights.
  - **Hand:** Scatter, Gather, Stillness, Healing Touch, Terror, Courage, Abundance, Fever, Lightning, Send Pilgrims.
- These touches act on the folk on screen, like the live layer itself; if the view is far out, it zooms in first.

## 42. The desktop app and the Songbook (v1.4, user-requested)
*Request: "make the game a non browser game that you can download which also has a desktop app icon for ease of
access. Also add fun fantasy themed music with a catalog of music that feels endless: up to 500 songs to shuffle
through… just make sure it fits the fantasy theme."*

### 42.1 Arklandia for the desktop
- **Tauri 2** (`src-tauri/`), the platform chosen in §18: the same game in its own window, no browser. The window
  opens maximised and goes full screen at once (Settings → *Full screen on start*); F11 or F toggles it.
- **Icon:** a dragon crossing the moon over a volcano in a gold frame (`src-tauri/app-icon.svg`); every size for
  Windows, macOS and Linux is generated from it (`npx tauri icon`).
- **Installers** (`.github/workflows/desktop.yml`), attached to a GitHub Release when a tag `v*` is pushed, or
  run by hand from the Actions tab:
  - Windows: `…_x64-setup.exe`; its last page has *Create desktop shortcut* ticked, and it adds a Start menu
    entry. An `.msi` is built too.
  - macOS: a universal `.dmg` (Apple silicon and Intel); drag Arklandia to Applications and the Dock.
  - Linux: `.AppImage`, `.deb` and `.rpm`. On its first run the app puts an Arklandia icon on the desktop and in the
    app menu (`~/.local/share/applications`).
  - The builds are not code-signed, so Windows SmartScreen and macOS Gatekeeper ask once.
- Saves, settings and favourites persist in the app's own storage. The web build stays (GitHub Pages, §40.1).
- Local build: `npm run desktop` (needs Rust; on Linux the WebKitGTK 4.1 libraries).

### 42.2 The Songbook: 500 songs
- **500 original songs** (`src/data/songbook.json`, built by `scripts/music/songbook.py`; moddable), each with a
  title, style, key, mode, tempo, meter, form and instruments. The game **composes** each one from its recipe and
  seed, the same way every time, and plays it live with Web Audio; nothing is downloaded or licensed. Songs run
  2¼–5 minutes, about **27 hours** in all.
- **16 styles:** Tavern song (40), Festival reel (32), Lament (34), Harp ballad (38), Elven air (34), Dwarven forge
  hymn (28), March (28), Battle anthem (32), Dragon epic (30), Sea shanty (30), Court dance (30), Lullaby (28),
  Mystic air (32), Pilgrim chant (28), Hunting song (28), Desert caravan (28).
- **The composer:** a motif of two bars (rhythm cells by meter and tempo, a contour of steps and leaps) is stated,
  answered from the next chord, varied and brought to a cadence; A sections close on the tonic and B/C sections on
  the fifth. Four-bar progressions in the song's mode; bass, arpeggio or strummed or held accompaniment; drums by
  style (bodhrán, tambourine, frame drum, tabor, march snare, war drums, timpani, anvil, darbuka, stomp and clap,
  chimes); an intro, the form two to four times (the second pass adds a countermelody in thirds, echoes or held
  tones), and an outro. Pipes and drones get their drone.
- **Instruments:** harp, lute, dulcimer and plucked bass by a Karplus–Strong string model; wooden flute, tin and
  low whistle, recorder, reed pipe and pipes with breath and vibrato; fiddle, cello and strings with bow, body and
  vibrato; horn with an opening filter; voices and choirs through vowel formants; bells; drums from tuned
  oscillators and noise. Loudness is evened out between styles.
- **The player** (♫ chip in the bottom bar, **M**): now playing, progress, Previous / Pause / Next (**N**),
  Shuffle (one random pass through all 500 before any repeats, remembered between sessions), favourites (♥, they
  come up twice as often), a catalogue of all 500 with search and a style filter, and the choice of *The Songbook*
  or the adaptive *World score* (§31).
- **Follow the world's mood** (on by default): the shuffle leans to marches and battle songs in war, laments and
  hymns in dark years or plague, dragon epics when a flight or eruption is near, shanties on the coast, and
  peaceful songs otherwise.
