// Dev-only page (vite dev: /dev/hud.html): the real play HUD over a still backdrop with a
// stand-in game state, for screenshots at any size. It is not an entry of the production build.
// ?state=ember|boss|party|empty picks a variant.
import { createRoot } from "react-dom/client";
import "../styles.css";
import { Play } from "../App";
import { IconDefs } from "../ui/icons";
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
const hud = {
  mode: "play", name: "Charlie Brock", level: 14, hp: 217, maxHp: 217, stam: 139, maxStam: 139, mana: 56, maxMana: 56, hunger: 71, hungerState: "satisfied",
  ember: state === "ember", emberReady: true, locked: false, weapon: "Finlay's Longsword", weaponId: "wpn_finlay_longsword", shield: true, prompt: state === "empty" ? "" : "Open the cache",
  objective: state === "empty" ? "" : "Find the Living Priest", objectiveSub: "A camp of last rites, west of the road", bearing: 0.4, dist: 84, camYaw: 0.2,
  place: "Veyrmarch", placeSub: "", placeAt: 0, placeBoss: false, toast: "", toastId: 0, talk: null, xp: 1868, xpLo: 1660, xpHi: 3320, crowns: 2072, load: null,
  boss: state === "boss" ? { id: "b", name: "The Grave King", hp: 620, max: 900, phase: 1, phaseName: "The Second Oath" } : null, bossLine: null, items: [{ uid: "h", id: "cons_bandage", name: "Bandage", count: 2, equipped: false, kind: "consumable" }],
  hour: 17.7, night: false, hurtAt: -1e9, combat: false, charge: 0, inDungeon: false, zone: "over", fps: 60, tip: null, pad: false, home: null, banner: null, perfHud: false,
  online: state === "party" ? { solo: false, code: "FEN-42", world: "Hearth", day: 3, status: "connected", runner: true, players: [{ name: "Charlie Brock", hp: 217, max: 217, dead: false, me: true, away: false, zone: "over" }, { name: "Finlay", hp: 120, max: 180, dead: false, me: false, away: false, zone: "over" }] } : { solo: true, code: "", world: "", day: 3, status: "connected", runner: true, players: [] },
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
