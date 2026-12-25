import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { BREAKFAST, HALO_ON, TURN_GLSL, armWaking, wakeTurn, waking, NOTICE_TURN, turnGlow, OWN_HOME, noticePaneColor, hearthPuff, homeChimney, homeLightsAt, homePaneColor, homeTurn, homeWindows, smokeTone } from "./home-windows.ts";

/** the seeds of the Hearthfen houses (world/overworld.ts) */
const HOMES = [1, 2, 3, 4, 5, 6, 8];

test("homes take their turns at different moments, the same for everyone", () => {
  const turns = HOMES.map(homeTurn).sort();
  for (const t of turns) assert.ok(t >= 0 && t < 1);
  assert.ok(turns[turns.length - 1] - turns[0] > 0.7, "spread over the evening");
  for (let i = 1; i < turns.length; i++) assert.ok(turns[i] - turns[i - 1] > 0.05, "no two together");
});

test("every home is dark without lamps and fully lit when they are", () => {
  for (const turn of [0, 0.5, 1]) {
    const [from, to] = homeLightsAt(turn);
    assert.ok(from > 0 && to > from && to <= 1);
  }
});

test("a home's pane is told apart from lantern glass and other windows by its colour", () => {
  const c = homePaneColor(1);
  assert.equal(c.r, 1);
  assert.equal(c.g, 0);
  assert.notEqual(new THREE.Color(0xffffff).g, 0);
  assert.notEqual(new THREE.Color(0xdfeaff).g, 0);
});

test("the shader hooks land in three's own standard material", () => {
  const mat = homeWindows(new THREE.MeshStandardMaterial());
  const lib = THREE.ShaderLib.standard;
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as Parameters<THREE.Material["onBeforeCompile"]>[0];
  mat.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  assert.match(shader.vertexShader, /vPane = vec4/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance = mix/);
  assert.equal(shader.uniforms.uWaking, waking);
  assert.match(shader.fragmentShader, /litTurn\(vPane\.w\)/);
});

test("a home's chimney thickens as its windows come on, and thins when the lamps are out", () => {
  const chimney = {};
  homeChimney(chimney, 5);
  const day = hearthPuff(chimney, 0, 0)!, night = hearthPuff(chimney, 1, 0)!;
  assert.ok(night.a > day.a * 2 && night.size > day.size);
  assert.notEqual(night.color, day.color);
  const [from] = homeLightsAt(homeTurn(5));
  assert.ok(hearthPuff(chimney, from, 0)!.a > day.a, "the fire is built up before the window shows it");
  assert.notEqual(hearthPuff(chimney, 1, 0)!.vx, hearthPuff(chimney, 1, 1.1)!.vx, "it curls");
});

test("other smoke is left alone", () => {
  assert.equal(hearthPuff({}, 1, 0), null);
});

test("other smoke keeps the grey it had by day, and loses its glow with the light", () => {
  assert.equal(smokeTone(0), 0x9a928a);
  const red = (hex: number) => new THREE.Color(hex).r;
  assert.ok(red(smokeTone(0.6)) < red(smokeTone(0)) && red(smokeTone(1)) < red(smokeTone(0)) * 0.25);
});

test("your own home is alight before any neighbour has begun", () => {
  const mine = homeLightsAt(homeTurn(OWN_HOME));
  for (const seed of HOMES.filter((h) => h !== OWN_HOME)) assert.ok(homeLightsAt(homeTurn(seed))[0] > mine[1]);
});

test("the noticeboard's lantern is fully lit before your window begins, and both before any neighbour", () => {
  const [notice, mine] = [NOTICE_TURN, homeTurn(OWN_HOME)].map(homeLightsAt);
  assert.ok(notice[0] < mine[0] && notice[1] <= mine[0] + 1e-9);
  for (const seed of HOMES.filter((h) => h !== OWN_HOME)) assert.ok(homeLightsAt(homeTurn(seed))[0] > mine[1]);
  assert.equal(noticePaneColor().b, NOTICE_TURN);
});

test("the neighbours light outward from the noticeboard, by where their houses really stand", () => {
  const village = readFileSync(new URL("../world/overworld.ts", import.meta.url), "utf8");
  const board = readFileSync(new URL("../world/noticeboard-sight.ts", import.meta.url), "utf8").match(/BOARD = \{ x: (-?[\d.]+), z: (-?[\d.]+)/)!;
  const houses = [...village.matchAll(/buildVillageHouse\(ctx, (-?[\d.]+), (-?[\d.]+),.*?seed: (\d+)/g)]
    .map(([, x, z, seed]) => ({ seed: +seed, far: Math.hypot(+x - +board[1], +z - +board[2]) }))
    .filter((h) => h.seed !== OWN_HOME)
    .sort((a, b) => a.far - b.far);
  assert.equal(houses.length, 7);
  houses.forEach((h, i) => assert.ok(!i || homeTurn(h.seed) > homeTurn(houses[i - 1].seed), `house ${h.seed} is out of order`));
});

test("a halo takes its window's turn, on the same thresholds as the glass", () => {
  assert.deepEqual(turnGlow({ x: 1, y: 2, z: 3 }, 2.2, 0.5), { x: 1, y: 2, z: 3, size: 2.2, color: 0xffa040, turn: 0.5 });
  const [from, to] = homeLightsAt(0);
  assert.ok(HALO_ON.includes(`${from} + turn * ${(homeLightsAt(1)[0] - from).toFixed(2)}`));
  assert.ok(HALO_ON.includes(`due + ${(to - from).toFixed(2)}`));
});

test("at dawn the neighbours darken first, your window after them and the lantern last", () => {
  // a lamp is out below its due, so the higher due goes dark sooner
  const off = (turn: number) => homeLightsAt(wakeTurn(turn))[0];
  const lantern = off(NOTICE_TURN), mine = off(homeTurn(OWN_HOME));
  assert.ok(mine > homeLightsAt(wakeTurn(NOTICE_TURN))[1], "your window is out before the lantern begins to fade");
  const others = HOMES.filter((h) => h !== OWN_HOME).map((h) => off(homeTurn(h))).sort((a, b) => a - b);
  assert.ok(others[0] > mine && mine > lantern);
  for (let i = 1; i < others.length; i++) assert.ok(others[i] - others[i - 1] > 0.02, "one by one");
  assert.ok(homeLightsAt(wakeTurn(1))[1] <= 1, "all are full at full lamps in either order");
});

test("the order changes only with every lamp full or every lamp out", () => {
  waking.value = 0;
  armWaking(0.6);
  assert.equal(waking.value, 0);
  armWaking((1.25 - 0.15) / 1.1);
  assert.equal(waking.value, 1);
  armWaking(0.4);
  assert.equal(waking.value, 1);
  armWaking((0.15 - 0.15) / 1.1);
  assert.equal(waking.value, 0);
  // the shaders: the lantern and anything with no turn of its own (below 0) keep their value, the rest wake as wakeTurn says
  assert.ok(TURN_GLSL.includes("turn == 0.0 ? turn : mix(turn, 0.25 + 0.75 * turn, uWaking)"));
  assert.ok(wakeTurn(-1) < 0);
});

test("the window glass itself reads the lamp level as it is drawn", () => {
  const mat = homeWindows(new THREE.MeshStandardMaterial());
  const draw = () => (mat.onBeforeRender as unknown as () => void)();
  waking.value = 0;
  mat.emissiveIntensity = 0.15 + 1.6; // what Game.ts sets with every lamp full
  draw();
  assert.equal(waking.value, 1);
  mat.emissiveIntensity = 0.15;
  draw();
  assert.equal(waking.value, 0);
});

test("a home getting up at dawn sends out a full plume that settles", () => {
  const chimney = {};
  homeChimney(chimney, 5);
  waking.value = 1;
  const asleep = hearthPuff(chimney, 1, 0)!;
  const up = hearthPuff(chimney, 0, 10)!;
  assert.ok(up.a > asleep.a && up.size > asleep.size);
  waking.value = 0; // every lamp out: the order goes back to evening, the fire is still going
  assert.ok(hearthPuff(chimney, 0, 10 + BREAKFAST / 2)!.size > hearthPuff(chimney, 0, 10 + BREAKFAST)!.size);
  assert.ok(hearthPuff(chimney, 0, 10 + BREAKFAST * 2)!.a < 0.13, "a thin day thread again");
});

test("smoke from a home never stands as a solid or a glowing column, at any hour", () => {
  const chimney = {};
  homeChimney(chimney, 5);
  waking.value = 0;
  const day = hearthPuff(chimney, 0, 0)!, dusk = hearthPuff(chimney, 0.55, 0)!, night = hearthPuff(chimney, 1, 0)!;
  waking.value = 1;
  hearthPuff(chimney, 1, 0);
  const up = hearthPuff(chimney, 0, 10)!;
  waking.value = 0;
  // a puff leaves every 0.18 s (Game.ts), so about fourteen lie over one another half way up, each at some 60% of its strength
  const hides = (a: number) => 1 - (1 - a * 0.6) ** 14;
  for (const [hour, p] of Object.entries({ day, dusk, night, up })) assert.ok(hides(p.a) < 0.9, `${hour}: ${hides(p.a).toFixed(2)} of what is behind it is gone`);
  // nothing lights a particle, so its colour has to be the hour's own: dim at night, and no paler at dawn than smoke by day
  const light = (hex: number) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  assert.ok(light(night.color) < light(day.color) * 0.25, `night ${light(night.color).toFixed(3)} beside day ${light(day.color).toFixed(3)}`);
  assert.ok(light(up.color) < light(day.color) * 1.3, `dawn ${light(up.color).toFixed(3)} beside day ${light(day.color).toFixed(3)}`);
  // the puffs burn out at different heights, so the top of the column frays instead of ending in a dome
  const lives = [0, 0.18, 0.36, 0.54, 0.72, 0.9].map((t) => hearthPuff(chimney, 1, t)!.life);
  assert.ok(Math.max(...lives) - Math.min(...lives) > 0.8 && lives.every((l) => l > 3 && l < 6), lives.map((l) => l.toFixed(1)).join(" "));
});

test("no breakfast plume in the evening or for someone who joins by day", () => {
  const chimney = {};
  homeChimney(chimney, 6);
  waking.value = 0;
  assert.ok(hearthPuff(chimney, 0, 0)!.a < 0.13);
});
