// Every content file by name (§30 mod support). The objects here are the very ones the game's modules import, so a
// mod merged into them before those modules first run changes the game everywhere. Balance sheets are not content.
import achievementsJson from "./achievements.json";
import afterlivesJson from "./afterlives.json";
import anatomyJson from "./anatomy.json";
import animationsJson from "./animations.json";
import architectureJson from "./architecture.json";
import armsJson from "./arms.json";
import biomesJson from "./biomes.json";
import climateJson from "./climate.json";
import creaturesJson from "./creatures.json";
import dragonsJson from "./dragons.json";
import magicJson from "./magic.json";
import modesJson from "./modes.json";
import momentsJson from "./moments.json";
import mountsJson from "./mounts.json";
import pantheonsJson from "./pantheons.json";
import powersJson from "./powers.json";
import scenesJson from "./scenes.json";
import speciesJson from "./species.json";
import techsJson from "./techs.json";
import variantsJson from "./variants.json";
import worksJson from "./works.json";

export const DATA: Record<string, Record<string, unknown>> = {
  "achievements.json": achievementsJson as unknown as Record<string, unknown>,
  "afterlives.json": afterlivesJson as unknown as Record<string, unknown>,
  "anatomy.json": anatomyJson as unknown as Record<string, unknown>,
  "animations.json": animationsJson as unknown as Record<string, unknown>,
  "architecture.json": architectureJson as unknown as Record<string, unknown>,
  "arms.json": armsJson as unknown as Record<string, unknown>,
  "biomes.json": biomesJson as unknown as Record<string, unknown>,
  "climate.json": climateJson as unknown as Record<string, unknown>,
  "creatures.json": creaturesJson as unknown as Record<string, unknown>,
  "dragons.json": dragonsJson as unknown as Record<string, unknown>,
  "magic.json": magicJson as unknown as Record<string, unknown>,
  "modes.json": modesJson as unknown as Record<string, unknown>,
  "moments.json": momentsJson as unknown as Record<string, unknown>,
  "mounts.json": mountsJson as unknown as Record<string, unknown>,
  "pantheons.json": pantheonsJson as unknown as Record<string, unknown>,
  "powers.json": powersJson as unknown as Record<string, unknown>,
  "scenes.json": scenesJson as unknown as Record<string, unknown>,
  "species.json": speciesJson as unknown as Record<string, unknown>,
  "techs.json": techsJson as unknown as Record<string, unknown>,
  "variants.json": variantsJson as unknown as Record<string, unknown>,
  "works.json": worksJson as unknown as Record<string, unknown>,
};
