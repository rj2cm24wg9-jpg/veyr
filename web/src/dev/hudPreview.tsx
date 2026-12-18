// Dev-only page (vite dev: /dev/hud.html): the real play HUD over a still backdrop with a
// stand-in game state, for screenshots at any size. It is not an entry of the production build.
// ?state=ember|boss|party|empty picks a variant; ?screen=bag opens the backpack, ?screen=craft the crafting tab.
import { createRoot } from "react-dom/client";
import "../styles.css";
import { Play } from "../App";
import { IconDefs } from "../ui/icons";
import { DESCRIPTIONS, ITEMS } from "../game/data/items";
import type { GameApi, Hud } from "../game/Game";

try { localStorage.setItem("veyrmarch.hint", "1"); } catch { /* private mode */ }
const q = new URLSearchParams(location.search);
const state = q.get("state") ?? "";
const slot = (id: string, name: string, count: number, kind: string, i: number) => ({ uid: id ? "u" + i : null, id, name, count, equipped: i === 0, kind, selected: i === 0 });
const bar: [string, string, number, string][] = [
  ["wpn_finlay_longsword", "Finlay's Longsword", 1, "weapon"], ["wpn_graveiron_axe", "Grave-iron Axe", 1, "weapon"], ["wpn_ember_bow", "Ember Bow", 1, "weapon"], ["wpn_copper_pick", "Copper Pick", 1, "weapon"],
  ["cons_draught", "Draught", 3, "consumable"], ["cons_bandage", "Bandage", 2, "consumable"], ["cons_roast", "Roast", 6, "consumable"], ["cons_stew", "Stew", 4, "consumable"],
  ["cons_bread", "Bread", 12, "consumable"], ["", "", 0, ""],
];
const pack: [string, number, boolean][] = [
  ["wpn_finlay_longsword", 1, true], ["wpn_graveiron_axe", 1, false], ["wpn_ember_bow", 1, false], ["wpn_copper_pick", 1, false],
  ["arm_gi_head", 1, true], ["arm_gi_chest", 1, true], ["arm_gi_hands", 1, false], ["arm_gi_legs", 1, true], ["arm_gi_feet", 1, true],
  ["cons_draught", 3, false], ["cons_bandage", 2, false], ["cons_roast", 6, false], ["cons_stew", 4, false], ["cons_bread", 12, false], ["mat_meat", 3, false],
  ["mat_wood", 24, false], ["mat_flint", 9, false], ["mat_stone", 31, false], ["mat_iron", 7, false], ["herb_marigold", 5, false], ["gem_ruby", 1, false],
  ["mat_steel", 4, false], ["mat_leather", 6, false], ["mat_grave_dust", 2, false], ["key_crown_shard", 1, false], ["trk_hound_bell", 1, true],
];
const items = pack.filter(([id]) => ITEMS[id]).map(([id, count, equipped], i) => {
  const d = ITEMS[id];
  return { uid: "p" + i, id, name: d.name, count, equipped, kind: d.kind, slot: d.slot, desc: DESCRIPTIONS[id] ?? "", dmg: d.damage, def: d.defence, rarity: d.rarity, tier: d.tier,
    passive: d.passive ?? "", set: d.set ?? "", mod: "", modText: "", food: 0, raw: id === "mat_meat", enchants: [] };
});
const screen = q.get("screen") ?? "";
const hud = {
  station: screen === "craft" ? "bench" : "hand", craftsHidden: 3,
  stationUpgrades: screen === "craft" ? [{ key: "wb", name: "Workbench", cost: "Wood 24/12 · Iron 7/4", ok: true, inputs: [{ id: "mat_wood", n: 12, have: 24 }, { id: "mat_iron", n: 4, have: 7 }] }] : [],
  crafts: ([["recipe_stone_knife", "Stone Knife", "wpn_stone_knife", [["mat_flint", 2], ["mat_wood", 1]]], ["recipe_bandage", "Bandage", "cons_bandage", [["mat_fibre", 2]]],
    ["r_pick", "Iron Pick", "wpn_iron_pick", [["mat_iron", 3], ["mat_wood", 2]]], ["r_steel", "Steel Ingot", "mat_steel", [["mat_iron", 2], ["mat_coal", 1]]],
    ["r_helm", "Grave Iron Helm", "arm_gi_head", [["mat_grave_iron", 3], ["mat_leather", 1]]], ["r_stew", "Hearty Stew", "cons_stew", [["mat_meat", 2], ["mat_wheat", 1]]]] as [string, string, string, [string, number][]][])
    .map(([id, name, out, ins], k) => {
      const inputs = ins.map(([i, n]) => ({ id: i, n, have: items.find((x) => x.id === i)?.count ?? 0 }));
      const ok = inputs.every((i) => i.have >= i.n);
      return { id, name, out, ok: ok && k !== 4, have: inputs.map((i) => `${ITEMS[i.id]?.name} ${i.have}/${i.n}`).join(" · "), station: k === 5 ? "cook" : k > 2 ? "forge" : "bench", can: k <= 2, level: k === 4 ? 18 : 1, locked: k === 4, inputs };
    }), waystoneNote: "", defence: 34, homeTravel: true,
  mode: screen ? "bag" : "play",
  ember: state === "ember", emberReady: true, locked: false, weapon: "Finlay's Longsword", weaponId: "wpn_finlay_longsword", shield: true, prompt: state === "empty" ? "" : "Open the cache",
  objective: state === "empty" ? "" : "Find the Living Priest", objectiveSub: "A camp of last rites, west of the road", bearing: 0.4, dist: 84, camYaw: 0.2,
  place: "Veyrmarch", placeSub: "", placeAt: 0, placeBoss: false, toast: "", toastId: 0, talk: null, xp: 1868, xpLo: 1660, xpHi: 3320, crowns: 2072, load: 46,
  boss: state === "boss" ? { id: "b", name: "The Grave King", hp: 620, max: 900, phase: 1, phaseName: "The Second Oath" } : null, bossLine: null, items,
  hour: 17.7, night: false, hurtAt: -1e9, combat: false, charge: 0, inDungeon: false, zone: "over", fps: 60, tip: null, pad: false, home: null, banner: null, perfHud: false,
  online: state === "party" ? { solo: false, code: "FEN-42", world: "Hearth", day: 3, status: "connected", runner: true, players: [{ name: "Aldric Vane", hp: 217, max: 217, dead: false, me: true, away: false, zone: "over" }, { name: "Finlay", hp: 120, max: 180, dead: false, me: false, away: false, zone: "over" }] } : { solo: true, code: "", world: "", day: 3, status: "connected", runner: true, players: [] },
  radar: { r: 60, pts: [[10, -14, "e"], [-22, 8, "n"], [30, 22, "s"], [-8, -30, "o"]] },
  hotbar: { selected: 0, slots: bar.map(([id, name, count, kind], i) => slot(id, name, count, kind, i)) },
  steed: { has: false, riding: false, calling: false },
} as unknown as Hud;
const api = new Proxy({}, { get: () => () => {} }) as GameApi;

createRoot(document.getElementById("root")!).render(
  <div className="vm-root" style={{ background: `#2a3324 url(/art/zone-over.webp) center / cover` }}>
    <IconDefs />
    <Play api={api} hud={hud} />
  </div>,
);
