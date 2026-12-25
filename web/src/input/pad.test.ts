import assert from "node:assert/strict";
import { test } from "node:test";
import { LB, PAD_DEFAULTS, PadLayers, PadReader, PadReturn, SHIFT, assistTurn, padActionFor, padActions, padCode, padLabel, parsePadBindings, parsePadSettings, rebindPad, stick, type PadLike } from "./pad.ts";

const pad = (index: number, down: number[] = [], axes = [0, 0, 0, 0]): PadLike => ({
  index, connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })),
});
const names = (l: PadLayers, r: PadReader, down: number[], dt = 0.016) => l.events(r.read([pad(0, down)], PAD_DEFAULTS), dt).map((e) => (e.down ? "+" : "-") + e.action);

test("every action has its own button to begin with", () => {
  const codes = padActions.map((a) => padCode(a, {}));
  assert.equal(new Set(codes).size, codes.length);
});

test("the assignment's own buttons are the defaults", () => {
  const want = { attack: 7, block: 6, hotNext: 5, hotPrevious: 4, sprint: 10, perspective: 11, dodge: 1, interact: 2, swap: 3, bag: 8, craft: 13, journal: 14, map: 15, pause: 9, gear: 12 };
  for (const [a, c] of Object.entries(want)) assert.equal(padCode(a as "attack", {}), c, a);
});

test("binding onto a used button swaps the two", () => {
  const { next, issue, swapped } = rebindPad("dodge", 0, {});
  assert.equal(issue, "");
  assert.equal(swapped, "lock");
  assert.equal(padActionFor(0, next), "dodge");
  assert.equal(padActionFor(1, next), "lock");
  assert.deepEqual(rebindPad("dodge", 1, next).next, {}, "swapping back leaves nothing stored");
});

test("a held action cannot be put on LB, nor pushed there by a swap", () => {
  assert.match(rebindPad("attack", LB, {}).issue, /held down/);
  assert.match(rebindPad("block", SHIFT + 1, {}).issue, /held down/);
  assert.match(rebindPad("heal", 7, {}).issue, /held down/);
});

test("stored bindings that would share a button are dropped", () => {
  assert.deepEqual(parsePadBindings('{"dodge":7}'), {});
  assert.deepEqual(parsePadBindings('{"dodge":0,"lock":1,"nonsense":3}'), { dodge: 0, lock: 1 });
  assert.deepEqual(parsePadBindings("not json"), {});
  assert.deepEqual(parsePadBindings("null"), {});
});

test("a layout saved while View was equipment is kept, not dropped", () => {
  // Quick heal had been moved onto View, which sent equipment to LB + B
  const kept = parsePadBindings(JSON.stringify({ heal: 8, gear: SHIFT + 1 }));
  assert.deepEqual([padCode("heal", kept), padCode("gear", kept), padCode("bag", kept)], [8, SHIFT + 1, 12]);
  // the backpack had been moved to RB, which sent the next slot to D-pad up
  const other = parsePadBindings('{"bag":5,"hotNext":12}');
  assert.deepEqual([padCode("bag", other), padCode("hotNext", other), padCode("gear", other)], [5, 12, 8]);
  // nothing to do with either button: the new places apply
  const free = parsePadBindings('{"dodge":0,"lock":1}');
  assert.deepEqual([padCode("bag", free), padCode("gear", free)], [8, 12]);
});

test("settings are kept inside their ranges", () => {
  const s = parsePadSettings('{"look":9999,"deadLeft":-4,"aim":"fast","invertY":true}');
  assert.deepEqual([s.look, s.deadLeft, s.aim, s.invertY], [220, 5, PAD_DEFAULTS.aim, true]);
});

test("the dead zone is round, starts from nothing and reaches full at the rim", () => {
  assert.deepEqual(stick(0.1, 0.1, 18), [0, 0]);
  assert.ok(stick(0.19, 0, 18)[0] < 0.02);
  assert.equal(stick(1, 0, 18)[0], 1);
  const [x, y] = stick(1, 1, 18);
  assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-9);
});

test("LB alone is the previous slot on release; with a button it is the second layer", () => {
  const l = new PadLayers(), r = new PadReader();
  assert.deepEqual(names(l, r, [LB]), []);
  assert.deepEqual(names(l, r, []), ["+hotPrevious", "-hotPrevious"]);
  names(l, r, [LB]);
  assert.deepEqual(names(l, r, [LB, 1]), ["+heal"]);
  assert.deepEqual(names(l, r, [LB]), ["-heal"]);
  assert.deepEqual(names(l, r, []), [], "a used LB does not also change the slot");
});

test("LB held a while to read the layer changes nothing when let go", () => {
  const l = new PadLayers(), r = new PadReader();
  names(l, r, [LB]);
  names(l, r, [LB], 0.6);
  assert.deepEqual(names(l, r, []), []);
});

test("a held trigger still attacks while LB is down, and its release is its own", () => {
  const l = new PadLayers(), r = new PadReader();
  names(l, r, [LB]);
  assert.deepEqual(names(l, r, [LB, 7]), ["+attack"]);
  assert.deepEqual(names(l, r, [7]).includes("-attack"), false);
  assert.deepEqual(names(l, r, []), ["-attack"]);
});

test("a controller that goes says so once and lets its buttons go", () => {
  const r = new PadReader();
  r.read([pad(0, [7])], PAD_DEFAULTS);
  const f = r.read([null], PAD_DEFAULTS);
  assert.deepEqual([f.on, f.lost, f.released], [false, true, [7]]);
  assert.equal(r.read([null], PAD_DEFAULTS).lost, false);
});

test("the controller in use leads when there are two", () => {
  const r = new PadReader();
  r.read([pad(0), pad(1)], PAD_DEFAULTS);
  assert.deepEqual(r.read([pad(0), pad(1, [0])], PAD_DEFAULTS).pressed, [0]);
  assert.deepEqual(r.read([pad(0, [3]), pad(1, [0])], PAD_DEFAULTS).pressed, [], "not taken while its button is down");
  assert.deepEqual(r.read([pad(0, [3]), pad(1)], PAD_DEFAULTS).pressed, [3]);
});

test("aim assist only nudges, and only near the middle of the view", () => {
  assert.equal(assistTurn(0.5, 0.016), 0);
  const t = assistTurn(0.1, 0.016);
  assert.ok(t > 0 && t < 0.02);
});

test("labels name the layer", () => assert.equal(padLabel(SHIFT + 1), "LB + B"));

test("the press that answers a lost controller does nothing else", () => {
  const back = new PadReturn(), r = new PadReader();
  const take = (...down: number[]) => back.take(r.read([pad(0, down)], PAD_DEFAULTS));
  assert.equal(take(0), false, "nothing was lost");
  take();
  back.lose();
  assert.equal(take(), false, "it is back, untouched");
  assert.deepEqual([take(1), take(1), take()], [true, true, true], "pressed, held, let go");
  assert.equal(take(1), false, "the next press is the player's");
});

test("a lost controller answered by touch or keys costs no later press", () => {
  const back = new PadReturn();
  back.lose();
  back.clear();
  assert.equal(back.take({ down: new Set([0]), pressed: [0] }), false);
});
