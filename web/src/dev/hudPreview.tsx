// Dev-only page (vite dev: /dev/hud.html): the real play HUD over a still backdrop with a
// stand-in game state, for screenshots at any size. It is not an entry of the production build.
// ?state=ember|boss|party|empty picks a variant; ?screen=bag|pause opens the backpack or the pause menu; ?art=zone-waste
// changes the backdrop; ?hud={"toast":"Not here."} sets anything else. For subtitles, in the console:
// captions.show("boss", "The Grave King", "Kneel.", 60, performance.now())
import { createRoot } from "react-dom/client";
import { Play } from "../App";
import { IconDefs } from "../ui/icons";
import { applyHudText } from "../ui/hudText";
import { DESCRIPTIONS, ITEMS } from "../game/data/items";
import type { GameApi, Hud } from "../game/Game";
import { captions } from "../voice/captions";
// after the parts' own CSS, and in this order, as in main.tsx: a rule wins here only if it wins in the game
import "@fontsource/cinzel/latin-500.css";
import "@fontsource/cinzel/latin-700.css";
import "@fontsource/alegreya-sans/latin-400.css";
import "@fontsource/alegreya-sans/latin-400-italic.css";
import "@fontsource/alegreya-sans/latin-700.css";
import "../styles.css";
import "../ui/phoneHud.css";

applyHudText();
Object.assign(window, { captions });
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
const hud = {
  station: "hand", stationUpgrades: [], crafts: [], craftsHidden: 0, waystoneNote: "", defence: 34, homeTravel: true,
  mode: q.get("screen") ?? "play", name: "Aldric Vane", level: 14, hp: 217, maxHp: 217, stam: 139, maxStam: 139, mana: 56, maxMana: 56, hunger: 71, hungerState: "satisfied",
  ember: state === "ember", emberReady: true, locked: false, weapon: "Finlay's Longsword", weaponId: "wpn_finlay_longsword", shield: true, prompt: state === "empty" ? "" : "Open the cache",
  objective: state === "empty" ? "" : "Find the Living Priest", objectiveSub: "A camp of last rites, west of the road", bearing: 0.4, dist: 84, camYaw: 0.2,
  place: "Veyrmarch", placeSub: "", placeAt: 0, placeBoss: false, toast: "", toastId: 0, talk: null, xp: 1868, xpLo: 1660, xpHi: 3320, crowns: 2072, load: 46,
  boss: state === "boss" ? { id: "b", name: "The Grave King", hp: 620, max: 900, phase: 1, phaseName: "The Second Oath" } : null, items,
  hour: 17.7, night: false, hurtAt: -1e9, combat: false, charge: 0, inDungeon: false, zone: "over", fps: 60, tip: null, pad: false, home: null, banner: null, perfHud: false, journal: [],
  online: state === "party" ? { solo: false, code: "FEN-42", world: "Hearth", day: 3, status: "connected", runner: true, players: [{ name: "Aldric Vane", hp: 217, max: 217, dead: false, me: true, away: false, zone: "over" }, { name: "Finlay", hp: 120, max: 180, dead: false, me: false, away: false, zone: "over" }] } : { solo: true, code: "", world: "", day: 3, status: "connected", runner: true, players: [] },
  radar: { r: 60, pts: [[10, -14, "e"], [-22, 8, "n"], [30, 22, "s"], [-8, -30, "o"]] },
  hotbar: { selected: 0, slots: bar.map(([id, name, count, kind], i) => slot(id, name, count, kind, i)) },
  steed: { has: false, riding: false, calling: false },
  view: { first: false, fov: 60, sensitivity: 100, bob: 0 }, quality: "medium", motionBlur: false, muted: false, musicMuted: false, nowPlaying: "Hearthfen by day",
  vol: { master: 1, voice: 1, boss: 1, music: 0.7, ambience: 0.8, sfx: 0.8 },
  ...JSON.parse(q.get("hud") ?? "{}"),
} as unknown as Hud;
const api = new Proxy({}, { get: () => () => {} }) as GameApi;

createRoot(document.getElementById("root")!).render(
  <div className="vm-root" style={{ background: `#2a3324 url(/art/${q.get("art") ?? "zone-over"}.webp) center / cover` }}>
    <IconDefs />
    <Play api={api} hud={hud} />
  </div>,
);
