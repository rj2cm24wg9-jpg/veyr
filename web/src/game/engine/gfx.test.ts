import test from "node:test";
import assert from "node:assert/strict";
import {
  below, GFX_OPTIONS, GRASS_DENSITY, GRASS_METRES, guessQuality, optionsFor, ownChanges, Pace, PIXEL_CAP, PRESETS, QUALITIES,
  resolveGfx, storedChanges, storedQuality, storeQuality, tierOf, VIEW_METRES, type Gfx,
} from "./gfx.ts";

const store = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
};

test("Low, Medium and High keep the distances they had before there were five presets", () => {
  assert.deepEqual((["low", "medium", "high"] as const).map((q) => VIEW_METRES[PRESETS[q].view]), [95, 150, 200]);
  assert.deepEqual((["low", "medium", "high"] as const).map((q) => GRASS_METRES[PRESETS[q].grass]), [0, 40, 60]);
  assert.deepEqual((["low", "medium", "high"] as const).map((q) => PIXEL_CAP[q]), [1, 1.5, 2]);
  assert.equal(PRESETS.low.shadows, 0);
  assert.equal(GRASS_DENSITY[PRESETS.low.grass], 0);
});

test("no preset gives up anything the one below it has", () => {
  for (let i = 1; i < QUALITIES.length; i++) {
    const a = PRESETS[QUALITIES[i - 1]], b = PRESETS[QUALITIES[i]];
    for (const k of Object.keys(a) as (keyof Gfx)[]) if (k !== "adaptive") assert.ok(Number(b[k]) >= Number(a[k]), `${QUALITIES[i]}.${k}`);
  }
});

test("every preset's own level is one the player can pick back", () => {
  for (const q of QUALITIES) for (const o of optionsFor(q)) assert.ok(o.values.some(([v]) => v === PRESETS[q][o.key]), `${q}.${o.key}`);
});

test("Ultra and Cinematic are High to code that knows three tiers", () => {
  assert.deepEqual(QUALITIES.map(tierOf), ["low", "medium", "high", "high", "high"]);
  assert.deepEqual(QUALITIES.map(below), [null, "low", "medium", "high", "ultra"]);
});

test("own settings lie over the preset, and nonsense from storage is ignored", () => {
  assert.equal(resolveGfx("high", { grass: 4 }).grass, 4);
  assert.deepEqual(resolveGfx("high", { grass: 99, ao: "yes", nope: 1 } as unknown as Partial<Gfx>), PRESETS.high);
  // Low has no composer and no shadow pass: asking for them there does nothing
  assert.deepEqual(resolveGfx("low", { shadows: 4, ao: 2, bloom: true }), PRESETS.low);
  assert.deepEqual(ownChanges("high", resolveGfx("high", { grass: 4, ao: 1 })), { grass: 4 });
  assert.deepEqual(ownChanges("ultra", PRESETS.ultra), {});
});

test("a stored choice always wins, and the old key stays readable by an older build", () => {
  assert.equal(storedQuality(store()), null);
  assert.equal(storedQuality(store({ "veyrmarch.quality": "medium" })), "medium");
  const s = store();
  storeQuality(s, "cinematic", { ao: 0 });
  assert.equal(s.m.get("veyrmarch.quality"), "high");
  assert.equal(storedQuality(s), "cinematic");
  assert.deepEqual(storedChanges(s), { ao: 0 });
  // a script (or an older build) that then writes only the old key is obeyed
  s.setItem("veyrmarch.quality", "low");
  assert.equal(storedQuality(s), "low");
  assert.deepEqual(storedChanges(store({ "veyrmarch.gfx": "{broken" })), {});
  assert.deepEqual(storedChanges(store({ "veyrmarch.gfx": "null" })), {});
});

test("only hardware known to be strong is raised above Low", () => {
  const guess = (gpu: string, touch = false) => guessQuality({ gpu, touch });
  for (const [gpu, want] of [
    ["ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)", "low"],
    ["llvmpipe (LLVM 15.0.7, 256 bits)", "low"],
    ["ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)", "low"],
    ["", "low"],
    ["Some Chip Nobody Has Heard Of", "low"],
    ["ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)", "low"],
    ["Intel(R) HD Graphics 400, or similar", "low"],
    ["ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x00009A49) Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (Intel, Intel(R) Arc(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["ANGLE (Intel, Intel(R) Arc(TM) B580 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 (0x00002786) Direct3D11 vs_5_0 ps_5_0, D3D11)", "ultra"],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU Direct3D11 vs_5_0 ps_5_0, D3D11)", "ultra"],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 3050 Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["ANGLE (NVIDIA, NVIDIA GeForce RTX 2060 Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["NVIDIA GeForce GTX 980, or similar", "high"],
    ["ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (NVIDIA, NVIDIA GeForce MX450 Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (NVIDIA, NVIDIA GeForce 210 Direct3D11 vs_4_1 ps_4_1, D3D11)", "low"],
    ["ANGLE (AMD, AMD Radeon RX 7800 XT Direct3D11 vs_5_0 ps_5_0, D3D11)", "ultra"],
    ["ANGLE (AMD, AMD Radeon RX 6600 Direct3D11 vs_5_0 ps_5_0, D3D11)", "high"],
    ["ANGLE (AMD, Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "medium"],
    ["ANGLE (AMD, AMD Radeon(TM) Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)", "low"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)", "high"],
    ["ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)", "ultra"],
    ["Apple GPU", "medium"],
    ["Adreno (TM) 740", "low"],
    ["Mali-G78", "low"],
  ] as const) assert.equal(guess(gpu), want, gpu);
  // phones and tablets are never raised, whatever their chip says
  for (const gpu of ["Apple GPU", "Apple M4", "Adreno (TM) 830"]) assert.equal(guess(gpu, true), "low");
});

/** Runs a pace against a machine whose frame takes `cpu` seconds, or `gpu` seconds at full resolution, whichever is longer. */
function play(pace: Pace, seconds: number, cpu: number, gpu: number) {
  const seen: number[] = [];
  for (let t = 0; t < seconds; ) {
    const dt = Math.max(1 / 60, cpu, gpu * pace.share ** 2);
    t += dt;
    if (pace.frame(dt)) seen.push(pace.share);
  }
  return seen;
}

test("a struggling graphics chip gets fewer pixels until it holds the rate, and no fewer", () => {
  const pace = new Pace();
  play(pace, 30, 0.004, 0.03);
  assert.ok(pace.share < 0.9 && pace.share >= 0.7, `settled at ${pace.share}`);
  assert.ok(0.03 * pace.share ** 2 <= 1 / 49, "still slow");
});

test("resolution is given back when there is room, and does not swing to and fro", () => {
  const pace = new Pace();
  play(pace, 20, 0.004, 0.034);
  const low = pace.share;
  play(pace, 60, 0.004, 0.012);
  assert.equal(pace.share, 1, `stayed at ${low}`);
  // right on the edge: one step up is too much for it
  const edge = new Pace();
  const moves = play(edge, 300, 0.004, 0.0245);
  assert.ok(moves.length < 16, `changed ${moves.length} times in five minutes: ${moves}`);
});

test("fewer pixels cannot help a slow processor or a 30 Hz screen, so the picture is left whole", () => {
  for (const cpu of [1 / 30, 0.06]) {
    const pace = new Pace();
    const moves = play(pace, 50, cpu, 0.005);
    assert.equal(pace.share, 1);
    assert.ok(moves.length <= 2, `tried ${moves.length} times`);
    assert.ok(pace.atFloor, "a preset may now be dropped instead");
  }
});

test("a machine that is far too slow is not walked down a tenth at a time", () => {
  const pace = new Pace();
  play(pace, 3, 0.004, 0.045);
  assert.ok(pace.share <= 0.7, `still at ${pace.share} after three seconds`);
  play(pace, 30, 0.004, 0.045);
  assert.ok(0.045 * pace.share ** 2 <= 1 / 49, "still slow");
});

test("a preset is dropped for a picture that stays slow, but never for a screen or a phone that only shows 30 a second", () => {
  // drawing is what holds it up, and the resolution has nothing left to give: 40 a second is not smooth
  const pixels = new Pace();
  play(pixels, 30, 0.004, 1 / 40 / 0.6 ** 2);
  assert.ok(pixels.share <= 0.6 && pixels.dropAt() > 40, "the chip is at its floor");
  // the game's own work fills the frame: a preset with fewer things in it helps
  const busy = new Pace();
  for (let t = 0; t < 20; t += 1 / 35) busy.frame(1 / 35, 0.024);
  assert.ok(busy.dropAt() > 35, "the processor is full");
  // 30 a second with time to spare is a cap, not a struggle
  const capped = new Pace();
  for (let t = 0; t < 20; t += 1 / 30) capped.frame(1 / 30, 0.008);
  assert.ok(capped.dropAt() < 30, "held to 30 on purpose");
  // and while there is resolution left to give up, that comes first, unless it is hopeless
  assert.equal(new Pace().dropAt(), 15);
});

test("a screen held to 30 a second keeps its preset and gets its sharpness back, however rough the first seconds were", () => {
  const pace = new Pace();
  for (let t = 0; t < 1.6; t += 1 / 20) pace.frame(1 / 20, 0.012); // still loading
  assert.ok(pace.share <= 0.7, "went down for it");
  for (let t = 0; t < 20; t += 1 / 30) pace.frame(1 / 30, 0.008);
  assert.equal(pace.share, 1);
  assert.ok(pace.dropAt() < 30);
  // a chip that only happens to sit at 30 at its floor finds out at once, and goes back
  const slow = new Pace();
  play(slow, 40, 0.004, 1 / 30 / 0.6 ** 2);
  assert.equal(slow.share, 0.6);
  assert.ok(slow.dropAt() > 30);
});

test("Low may lower its resolution too: it is where the weakest machines are, and has no preset below it", () => {
  assert.equal(PRESETS.low.adaptive, true);
  assert.equal(PRESETS.cinematic.adaptive, false);
});

test("it stops at the floor and shrugs off a hidden tab", () => {
  const pace = new Pace(0.6);
  play(pace, 40, 0.004, 0.2);
  assert.equal(pace.share, 0.6);
  assert.ok(pace.atFloor);
  assert.equal(new Pace().frame(9), false);
  pace.reset();
  assert.equal(pace.share, 1);
});

test("each option names a real field once", () => {
  const keys = GFX_OPTIONS.map((o) => o.key);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual([...keys].sort(), Object.keys(PRESETS.low).sort());
});
