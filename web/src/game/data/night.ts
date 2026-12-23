// NIGHT-01: where the night's creatures come from. Positions are local to their zone, like MOB_SPAWNS.
//
// Every slot is a real spawn the realm knows (gen-seed writes them into vm_mob_spawns beside MOB_SPAWNS), so a
// kill is credited and looted online the same as any other foe. What makes them different is that nothing
// stands at a slot until the night director (systems/night/director.ts) wakes it: night slots only after dusk,
// "always" slots (the mine's cave things, a sleeping bear) whenever the player is near, each kept to a budget.
//
// A group is a pack, a nest or a pair: its slots wake together and are kept clear of other groups.
// `chance` is rolled once a night per group (rare elites); a group without it wakes every night.

import type { ZoneId } from "./zones.ts";

/**
 * Whether the live shared realm has been seeded with the slots below (server/seed.sql). Until it has, it refuses their
 * kills as "Unknown foe", so shared realms go without night foes and Sera's hunt. Single player brings its own realm,
 * always seeded. Set to true in the release that follows the seed being applied to the live database.
 */
export const REALM_KNOWS_NIGHT: boolean = false;

export type NightKind = "spider" | "spiderling" | "broodmother" | "warg" | "gravewolf" | "bear" | "bat" | "ooze" | "skel_archer" | "wraith";

export type NightSlot = {
  key: string;
  kind: NightKind;
  zone: ZoneId;
  x: number;
  z: number;
  group: string;
  when: "night" | "always";
  /** a rare named-strength foe: counts against the zone's elite budget */
  elite?: boolean;
  /** 0..1, rolled once a night for the whole group */
  chance?: number;
};

const g = (group: string, zone: ZoneId, when: NightSlot["when"], list: [NightKind, number, number][], o: { elite?: boolean; chance?: number } = {}): NightSlot[] =>
  list.map(([kind, x, z], i) => ({ key: `nt_${group}_${i + 1}`, kind, zone, x, z, group, when, ...o }));

export const NIGHT_SLOTS: NightSlot[] = [
  // ---- Hearthfen & the Giant Forest: a warg that rouses the glade's wolves, webs in the deep wood, the dead at the old shrine
  ...g("ov_warg", "over", "night", [["warg", 28, 72]]),
  ...g("ov_web", "over", "night", [["spider", -24, 116], ["spider", -18, 121]]),
  ...g("ov_bats", "over", "night", [["bat", 62, 142], ["bat", 67, 147], ["bat", 57, 149]]),
  ...g("ov_dead", "over", "night", [["skel_archer", 72, 122], ["skel_archer", 70, 128]]),
  ...g("ov_wraith", "over", "night", [["wraith", 100, 60]], { elite: true, chance: 0.3 }),
  ...g("ov_bear", "over", "always", [["bear", 150, 150]]),
  // ---- the Medieval Kingdom: a pack on the Kingsroad's dark side, archers among the old graves
  ...g("kg_pack", "kingdom", "night", [["warg", -78, -100], ["gravewolf", -72, -106], ["gravewolf", -85, -108]]),
  ...g("kg_dead", "kingdom", "night", [["skel_archer", 128, -120], ["skel_archer", 134, -114]]),
  ...g("kg_bats", "kingdom", "night", [["bat", 120, -40], ["bat", 125, -35]]),
  ...g("kg_wraith", "kingdom", "night", [["wraith", -128, 60]], { elite: true, chance: 0.3 }),
  // ---- Blackwood: wargs, a web grove with a broodmother some nights, a bear that never leaves
  ...g("hu_pack", "hunt", "night", [["warg", 60, -110], ["gravewolf", 67, -105], ["gravewolf", 53, -104]]),
  ...g("hu_web", "hunt", "night", [["spider", -88, 92], ["spider", -82, 98]]),
  ...g("hu_brood", "hunt", "night", [["broodmother", -96, 116]], { elite: true, chance: 0.25 }),
  ...g("hu_bear", "hunt", "always", [["bear", 90, 110]]),
  // ---- the Dark Mire: oozes in the shallows, bats over the water, a wraith on the causeway
  ...g("mi_ooze", "mire", "always", [["ooze", -30, -124], ["ooze", -22, -130]]),
  ...g("mi_ooze2", "mire", "always", [["ooze", 100, -24]]),
  ...g("mi_bats", "mire", "night", [["bat", -104, 22], ["bat", -110, 28]]),
  ...g("mi_wraith", "mire", "night", [["wraith", 0, 132]]),
  // ---- the Undead Wasteland: the worst of it
  ...g("wa_pack", "waste", "night", [["warg", 100, 130], ["gravewolf", 106, 124], ["gravewolf", 94, 124], ["gravewolf", 100, 138]]),
  ...g("wa_dead", "waste", "night", [["skel_archer", -40, -60], ["skel_archer", -34, -66]]),
  ...g("wa_dead2", "waste", "night", [["skel_archer", 28, 22], ["skel_archer", 22, 28]]),
  ...g("wa_wraith", "waste", "night", [["wraith", -112, -112]], { elite: true, chance: 0.35 }),
  ...g("wa_wraith2", "waste", "night", [["wraith", 112, -124]]),
  // ---- the Lanternvein Mine: a cave is dangerous at every hour
  ...g("mn_web", "mine", "always", [["spider", -12, 38]]),
  ...g("mn_web2", "mine", "always", [["spider", 10, 66]]),
  ...g("mn_bats", "mine", "always", [["bat", 1, 18], ["bat", 3, 21]]),
  ...g("mn_ooze", "mine", "always", [["ooze", -4, 52]]),
  ...g("mn_brood", "mine", "always", [["broodmother", -1, 83]], { elite: true, chance: 0.2 }),
];
