import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameApi, Hud } from "../game/Game.ts";
import { PAD_DEFAULTS, PadReader, type PadLike } from "./pad.ts";
import { PadPlay, wordFor, workNow } from "./padPlay.ts";

const LB = 4, RT = 7, X = 2, A = 0, UP = 12, LEFT = 14, RIGHT = 15;
const pad = (down: number[]): PadLike => ({ index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });

/** A player with a controller: `hold` buttons for a frame and see what the game was told. */
function player(over: Partial<Hud> = {}) {
  const told: string[] = [], reader = new PadReader();
  const api = { press: (p: string) => told.push(p), cancelMouse: (a: boolean, b: boolean) => told.push(`cancel ${a} ${b}`), setStick() {}, setSprint() {}, turn() {} } as unknown as GameApi;
  const hud = { prompt: "", hold: false, combat: false, locked: false, weaponId: "wpn_iron_pick", home: null, dig: null, hotbar: { slots: [], selected: -1 }, ...over } as unknown as Hud;
  const play = new PadPlay(api, { open: () => {} });
  return { hud, told, hold(down: number[], dt = 0.016, live = true) { told.length = 0; play.step(reader.read([pad(down)], PAD_DEFAULTS), hud, dt, live); return [...told]; } };
}
const dig = (o: object = {}) => ({ depth: null, layer: "", choice: { name: "Soil", n: 3 }, choices: 2, canClimb: false, level: false, ...o }) as unknown as Hud["dig"];

test("on ground that can be dug the attack trigger leaves it to the game whether the blow is for the ground or a foe", () => {
  const p = player({ prompt: "Dig soil", hold: true });
  assert.deepEqual(p.hold([RT]), ["attackDown"]);
  assert.deepEqual(p.hold([RT], 0.3), [], "the game keeps the pick swinging: nothing is pressed again meanwhile");
  assert.deepEqual(p.hold([]), ["attackUp"]);
});

test("a rock or a bush that is no ground is worked as before, over and over", () => {
  const p = player({ prompt: "Mine copper" });
  assert.deepEqual(p.hold([RT]), ["interact"]);
  assert.deepEqual(p.hold([RT], 0.3), ["interact"]);
  assert.deepEqual(p.hold([]), []);
});

test("work begun on a bush never goes on into the turf under it; deep down it goes on into the rock", () => {
  const p = player({ prompt: "Gather berries" });
  assert.deepEqual(p.hold([RT]), ["interact"]);
  p.hud.prompt = "Dig soil"; p.hud.hold = true;
  assert.deepEqual([p.hold([RT], 0.3), p.hold([RT], 0.3)], [[], []]);
  p.hud.prompt = "Gather berries"; p.hud.hold = false;
  assert.deepEqual(p.hold([RT], 0.3), ["interact"], "the next bush is gathered as before");
  const q = player({ prompt: "Pick up 3 × Stone", dig: dig({ depth: 6 }) });
  q.hold([RT]);
  q.hud.prompt = "Dig stone"; q.hud.hold = true;
  assert.deepEqual(q.hold([RT], 0.3), ["interact"]);
});

test("the interact button digs for as long as it is held, and is let go even when the ground in view has gone", () => {
  const p = player({ prompt: "Dig soil", hold: true });
  assert.deepEqual(p.hold([X]), ["workDown"]);
  assert.deepEqual(p.hold([X], 0.3), []);
  p.hud.prompt = ""; p.hud.hold = false;
  assert.deepEqual(p.hold([]), ["workUp"]);
  const q = player({ prompt: "Pick up 3 × Stone" });
  assert.deepEqual([q.hold([X]), q.hold([])], [["interact"], []], "anything else is one press");
});

test("LB and the D-pad put ground back for as long as they are held, change it and level", () => {
  const p = player({ dig: dig() });
  p.hold([LB]);
  assert.deepEqual(p.hold([LB, LEFT]), ["putBack"]);
  assert.deepEqual(p.hold([LEFT], 0.3), [], "LB may be let go once it has begun");
  assert.deepEqual(p.hold([]), ["putBackUp"]);
  p.hold([LB]);
  assert.deepEqual(p.hold([LB, RIGHT]), ["nextEarth"]);
  p.hold([LB]);
  assert.deepEqual(p.hold([LB, UP]), ["levelGround"]);
});

test("below ground the steed's button is the way out", () => {
  const p = player({ dig: dig({ depth: 4, canClimb: true }) });
  p.hold([LB]);
  assert.deepEqual(p.hold([LB, A]), ["climbOut"]);
  p.hold([]); p.hud.dig = dig(); p.hold([LB]);
  assert.deepEqual(p.hold([LB, A]), ["steed"]);
});

test("a menu that opens lets go of the pick and of the ground in hand, once", () => {
  const p = player({ prompt: "Dig soil", hold: true, dig: dig() });
  p.hold([X]); p.hold([X, LB]); p.hold([X, LB, LEFT]);
  assert.deepEqual(p.hold([X, LB, LEFT], 0.016, false).sort(), ["putBackUp", "workUp"]);
  assert.deepEqual(p.hold([X, LB, LEFT], 0.016, false), []);
  const q = player({ prompt: "Dig soil", hold: true });
  q.hold([RT]);
  assert.deepEqual(q.hold([RT], 0.016, false), ["cancel true false"]);
});

test("the screen says what the attack trigger will do with the ground in view", () => {
  const on = (o: object) => workNow({ prompt: "Dig soil", hold: true, combat: false, weaponId: "wpn_iron_pick", dig: null, ...o } as Hud);
  assert.equal(on({}), "dig");
  assert.equal(on({ weaponId: "wpn_iron_sword" }), "", "on the grass a sword strikes; the interact button digs");
  assert.equal(on({ weaponId: "wpn_iron_sword", dig: dig({ depth: 4, canClimb: true }) }), "dig", "deep down every blow is for the rock");
  assert.equal(on({ combat: true }), "");
  assert.equal(on({ prompt: "Beat the turf flat" }), "beat", "levelling is work too");
  assert.equal(on({ prompt: "Granite · needs a Copper Pick", hold: false }), "");
  assert.equal(on({ prompt: "Gather berries", hold: false, weaponId: "wpn_iron_sword" }), "gather", "all other work as before");
});

test("what LB does is said for where the player is", () => {
  assert.deepEqual(["putBack", "steed", "levelGround", "heal"].map((a) => wordFor(a as "heal", dig({ canClimb: true, level: true }))), ["Put back Soil ×3", "Climb out", "Stop levelling", "Quick heal"]);
  assert.deepEqual([wordFor("steed", null), wordFor("putBack", dig({ choice: null }))], ["Steed", "Nothing dug"]);
});
