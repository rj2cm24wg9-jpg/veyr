import { BOSSES } from "./bosses.ts";
import { QUESTS } from "./quests.ts";
import { MOB_LOOT, MOB_SPAWNS, WORLD_FLAGS } from "./world.ts";
import { PORTALS } from "./zones.ts";

const arenaRoutes = {
  cookie: { portals: ["over_castle"], arenaFlags: ["slab", "nursery"] },
  bram: { portals: [], arenaFlags: [] },
  boe: { portals: ["over_kingdom", "kingdom_hunt", "hunt_kennel"], arenaFlags: ["kennel_plates", "kennel_gate"] },
  finlay: { portals: ["over_kingdom", "kingdom_mire", "mire_keep"], arenaFlags: ["keep_winch", "armoury", "crypt"] },
  grave_king: {
    portals: ["over_kingdom", "kingdom_mire", "mire_keep", "keep_waste", "waste_citadel"],
    arenaFlags: [],
  },
  stevie: { portals: ["over_burger"], arenaFlags: [] },
} as const;

const miniBossKinds = ["horse", "kennelmaster", "keep_knight", "grave_confessor", "warlord", "standard_bearer", "witch"] as const;

export const bossInventory = {
  arenaRoutes,
  arenas: Object.values(BOSSES).map((boss) => ({
    boss,
    quests: QUESTS.filter((quest) => quest.steps.some((step) => step.k === "boss" && step.boss === boss.id))
      .map((quest) => quest.id),
    portalsOut: PORTALS.filter((portal) => portal.flag === boss.flag).map((portal) => portal.id),
  })),
  miniBossKinds,
  miniBosses: MOB_SPAWNS.filter(([, kind]) => miniBossKinds.some((candidate) => candidate === kind))
    .filter(([spawn, kind]) => kind !== "keep_knight" || WORLD_FLAGS.some((rule) => rule.needsMob === spawn))
    .map(([spawn, kind, , , zone]) => ({
      spawn, kind, zone,
      drops: MOB_LOOT[kind],
      flags: WORLD_FLAGS.filter((rule) => rule.needsMob === spawn).map((rule) => rule.flag),
    })),
};
