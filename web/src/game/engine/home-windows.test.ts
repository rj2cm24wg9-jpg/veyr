import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { HALO_ON, NOTICE_TURN, turnGlow, OWN_HOME, noticePaneColor, hearthPuff, homeChimney, homeLightsAt, homePaneColor, homeTurn, homeWindows } from "./home-windows.ts";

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
  const shader = { vertexShader: lib.vertexShader, fragmentShader: lib.fragmentShader } as Parameters<THREE.Material["onBeforeCompile"]>[0];
  mat.onBeforeCompile(shader, undefined as unknown as THREE.WebGLRenderer);
  assert.match(shader.vertexShader, /vPane = vec4/);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance = mix/);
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

test("your own home is alight before any neighbour has begun", () => {
  const mine = homeLightsAt(homeTurn(OWN_HOME));
  for (const seed of HOMES.filter((h) => h !== OWN_HOME)) assert.ok(homeLightsAt(homeTurn(seed))[0] > mine[1]);
});

test("the noticeboard's lantern lights after your home and ahead of every neighbour", () => {
  const notice = homeLightsAt(NOTICE_TURN)[0];
  assert.ok(notice > homeLightsAt(homeTurn(OWN_HOME))[0]);
  for (const seed of HOMES.filter((h) => h !== OWN_HOME)) assert.ok(notice < homeLightsAt(homeTurn(seed))[0]);
  assert.equal(noticePaneColor().b, NOTICE_TURN);
});

test("a halo takes its window's turn, on the same thresholds as the glass", () => {
  assert.deepEqual(turnGlow({ x: 1, y: 2, z: 3 }, 2.2, 0.5), { x: 1, y: 2, z: 3, size: 2.2, color: 0xffa040, turn: 0.5 });
  const [from, to] = homeLightsAt(0);
  assert.ok(HALO_ON.includes(`${from} + turn * ${(homeLightsAt(1)[0] - from).toFixed(2)}`));
  assert.ok(HALO_ON.includes(`due + ${(to - from).toFixed(2)}`));
});
