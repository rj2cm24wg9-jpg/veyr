import assert from "node:assert/strict";
import test from "node:test";
import { Color, type BufferGeometry, DirectionalLight, MeshLambertMaterial, MeshStandardMaterial, PerspectiveCamera, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from "three";
import { BUILD, emptyHomestead, pieceKinds, piecePoint, snapPiece, type Piece } from "../systems/homestead.ts";
import { BINS, candlelit, FIRES, inDaylight, kindle, lampsOf, REACH, SLOTS, wallsOf, wallsRound, warmHands } from "./candlelight.ts";

const flat = () => 0;
const plotOf = (...pieces: Piece[]) => ({ ...emptyHomestead(), pieces });
/** How much of a lamp's light reaches a point past the walls round it: the shader's own sum, unfiltered. */
function reaches(walls: Piece[], lamp: { x: number; y: number; z: number }, x: number, y: number, z: number) {
  const row = new Float32Array(BINS * 4);
  wallsRound(lamp, wallsOf(plotOf(...walls), flat), row);
  const dx = x - lamp.x, dz = z - lamp.z, run = Math.abs(dx) + Math.abs(dz);
  const at = (dz < 0 ? 0.75 + 0.25 * dx / run : 0.25 - 0.25 * dx / run) * BINS, k = Math.floor(at), f = at - k;
  const [solid, gap, sill, head] = [0, 1, 2, 3].map((c) => row[(k % BINS) * 4 + c] * (1 - f) + row[((k + 1) % BINS) * 4 + c] * f);
  const rise = (y - lamp.y) / run, past = (near: number) => run > 1 / Math.max(near, 1e-4) + 0.05;
  return !past(solid) && (!past(gap) || (rise > sill && rise < head));
}

test("every fire is cast from beside its own flames, whichever way the piece is turned", () => {
  for (const [kind, fire] of Object.entries(FIRES)) {
    const geo = kindle(kind, BUILD[kind].geometry?.() ?? drawnInView(kind)), p = geo.attributes.position, rgb = geo.attributes.color;
    for (let turn = 0; turn < 4; turn++) {
      const piece = snapPiece(kind, 9, -46, turn), at = piecePoint(piece), [lamp] = lampsOf(plotOf(piece), () => 2);
      const near = [];
      for (let i = 0; i < p.count; i++) if (rgb.getX(i) > 1.5) near.push(new Vector3().fromBufferAttribute(p, i).applyAxisAngle(new Vector3(0, 1, 0), turn * Math.PI / 2).add(new Vector3(at.x, 2, at.z)).distanceTo(new Vector3(lamp.x, lamp.y, lamp.z)));
      assert.ok(near.length && Math.min(...near) < 0.6, `${kind} turned ${turn}: flames ${Math.min(...near)} m away`);
      assert.ok(Math.max(Math.abs(lamp.x - at.x), Math.abs(lamp.z - at.z)) < 0.85, "inside its own cell, clear of a wall on the edge");
    }
    assert.ok(fire!.bright > 0);
  }
});
/** The campfire is drawn in homestead-view, which node cannot load: its two painted flames stand in for it. */
function drawnInView(kind: string) {
  assert.equal(kind, "campfire");
  const geo = BUILD.torch.geometry!() as BufferGeometry, rgb = geo.attributes.color, was = new Color(0xffb347), flames = [new Color(0xef701c), new Color(0xffd261)];
  for (let i = 0; i < rgb.count; i++) if (Math.abs(rgb.getY(i) - was.g) < 1e-4) { const c = flames[i % 2]; rgb.setXYZ(i, c.r, c.g, c.b); geo.attributes.position.setY(i, 0.5); }
  return geo;
}

test("only fires burn, and only the forge gains anything to draw", () => {
  for (const kind of pieceKinds()) {
    const make = BUILD[kind].geometry;
    if (!make) continue;
    const before = make().index!.count / 3, geo = kindle(kind, make()), rgb = geo.attributes.color;
    let burning = 0;
    for (let i = 0; i < rgb.count; i++) if (rgb.getX(i) > 1.5) burning++;
    assert.equal(burning > 0, kind in FIRES, kind);
    assert.equal(geo.index!.count / 3 - before, kind === "base_forge" ? 2 : 0, kind);
  }
});

test("walls stop the light, a doorway and a window let through what they should, and a fence hides nothing", () => {
  const lamp = { x: 1, y: 1.8, z: 0 }; // the wall is on x = 2
  for (const kind of ["wall", "stone_wall", "palisade"]) {
    const wall = [snapPiece(kind, 2, 0, 1)];
    assert.ok(reaches(wall, lamp, 1.95, 1, 0.5), kind + ": its near face is lit");
    for (const [x, y, z] of [[2.06, 1, 0.5], [3, 0.16, 0], [5, 0.16, 2], [3, 2.3, -1]]) assert.ok(!reaches(wall, lamp, x, y, z), `${kind}: ${x},${y},${z} is dark`);
    assert.ok(reaches(wall, lamp, 3, 1, 4), "round its open end");
  }
  const door = [snapPiece("doorway", 2, 0, 1)];
  assert.ok(reaches(door, lamp, 3.5, 0.16, 0) && !reaches(door, lamp, 3.5, 0.16, 2) && !reaches(door, lamp, 2.3, 2.35, 0), "a wedge on the floor, not beside it nor over the lintel");
  const window = [snapPiece("window", 2, 0, 1)];
  assert.ok(reaches(window, lamp, 3.5, 0.6, 0) && !reaches(window, lamp, 2.3, 0.16, 0) && !reaches(window, lamp, 3.5, 1.9, 0), "from sill to head only");
  assert.ok(reaches([snapPiece("fence", 2, 0, 1)], lamp, 3, 0.16, 0));
  assert.ok(!reaches([...door, snapPiece("wall", 4, 0, 1)], lamp, 5, 0.16, 0), "a solid wall behind the doorway still stops it");
});

test("a closed room keeps its light in, corners and all, wherever in it the lamp stands", () => {
  const room = [snapPiece("wall", 0, 0, 1), snapPiece("stone_wall", 2, 0, 1), snapPiece("wall", 1, -1, 0), snapPiece("palisade", 1, 1, 0)];
  for (const [lx, lz] of [[1, 0], [1.77, 0.66], [0.2, -0.8], [1, 0.85]]) for (let a = 0.5; a < 720; a++) {
    const x = Math.cos(a * Math.PI / 360), z = Math.sin(a * Math.PI / 360), out = Math.min((x > 0 ? 2 - lx : -lx) / x, (z > 0 ? 1 - lz : -1 - lz) / z);
    assert.ok(!reaches(room, { x: lx, y: 1.8, z: lz }, lx + x * (out + 0.1), 0.2, lz + z * (out + 0.1)), `lamp ${lx},${lz}: out at ${a / 2} degrees`);
    assert.ok(reaches(room, { x: lx, y: 1.8, z: lz }, lx + x * (out - 0.03), 0.2, lz + z * (out - 0.03)), `lamp ${lx},${lz}: lit at ${a / 2} degrees`);
  }
});

test("the nearest few burn, changing over without a jump, and a salvaged one goes out at once", () => {
  const fires = candlelit(new MeshLambertMaterial());
  const torches = Array.from({ length: 12 }, (_, i) => snapPiece("torch", 1 + i * 2, 0, 0)), full = FIRES.torch!.bright;
  const burning = () => fires.uLamp.value.filter((l) => l.w > 0);
  fires.refresh(plotOf(...torches), flat);
  const eye = new Vector3(1, 1.7, 0);
  let t = 0;
  fires.aim(eye, t);
  assert.equal(burning().length, SLOTS);
  assert.ok(burning().every((l) => l.w > full * 0.9 && l.x <= 1 + 2 * (SLOTS - 1)), "alight at once, and the nearest");
  let was = fires.uLamp.value.map((l) => l.clone());
  for (; eye.x < 23; eye.x += 0.05) {
    fires.aim(eye, t += 1 / 60);
    fires.uLamp.value.forEach((l, i) => {
      assert.ok(Math.abs(l.w - was[i].w) < full * 0.09, "no jump");
      assert.ok(l.x === was[i].x || Math.min(l.w, was[i].w) < full * 0.09, "none moves while it burns");
    });
    was = fires.uLamp.value.map((l) => l.clone());
  }
  for (let i = 0; i < 60; i++) fires.aim(eye, t += 1 / 60);
  assert.ok(burning().length === SLOTS && burning().every((l) => l.x >= 23 - 2 * SLOTS), "the other end burns now");
  // as many again at one distance: the nearest rule must not put them all out
  const ring = Array.from({ length: 8 }, (_, i) => snapPiece("torch", [-3, -1, 1, 3, -3, -1, 1, 3][i], i < 4 ? -4 : 4, 0));
  fires.refresh(plotOf(...ring), flat);
  fires.aim(new Vector3(0, 1.7, 0), t += 1 / 60);
  assert.ok(burning().length === SLOTS && burning().every((l) => l.w > full * 0.9));
  fires.refresh(plotOf(ring[0]), flat);
  assert.equal(burning().length, burning().filter((l) => l.x === -3 && l.z === -4).length, "only the one left can still burn");
  fires.refresh(plotOf(), flat);
  fires.aim(eye, t += 1 / 60);
  assert.equal(burning().length, 0);
});

test("firelight is whole at night and faint at noon", () => {
  assert.equal(inDaylight(0.12), 1);
  assert.ok(inDaylight(1.6) > 0.7 && inDaylight(2.6) < 0.25);
  assert.ok(REACH > 4);
});

test("the ground and the grass catch the same light, keep what they already did, and give it back", () => {
  const solid = new MeshLambertMaterial(), fires = candlelit(solid), restored: (() => void)[] = [];
  for (const [mat, lib] of [[new MeshLambertMaterial(), ShaderLib.lambert], [new MeshStandardMaterial(), ShaderLib.standard]] as const) {
    let own = 0;
    const compile = () => { own++; }, key = () => "ground";
    Object.assign(mat, { onBeforeCompile: compile, customProgramCacheKey: key });
    fires.light(mat);
    const shader = { uniforms: {}, fragmentShader: lib.fragmentShader } as WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader, null as unknown as WebGLRenderer);
    assert.equal(own, 1, "its own patch still runs");
    assert.equal(shader.uniforms.uLamp, fires.uLamp, "one set of fires for all");
    assert.ok(shader.fragmentShader.includes("uHearth.w") && !shader.fragmentShader.includes("vColor.r > 1.5"), "no painted ground can burn");
    assert.ok(mat.customProgramCacheKey().startsWith("ground|"));
    mat.addEventListener("dispose", () => assert.fail("not ours to dispose"));
    restored.push(() => assert.deepEqual([mat.onBeforeCompile, mat.customProgramCacheKey], [compile, key]));
  }
  solid.dispose(); // a change of quality disposes the material and keeps using it
  assert.notEqual(solid.onBeforeCompile, new MeshLambertMaterial().onBeforeCompile, "still lit");
  fires.dispose();
  restored.forEach((check) => check());
});

test("the ball round the fires holds all they reach, and is nothing when they are out", () => {
  const fires = candlelit(new MeshLambertMaterial()), torches = [snapPiece("torch", 1, 1, 0), snapPiece("torch", 9, 1, 0)];
  fires.refresh(plotOf(...torches), flat);
  fires.aim(new Vector3(5, 1.7, 0), 1);
  const ball = fires.uHearth.value;
  for (const l of fires.uLamp.value.filter((l) => l.w > 0)) for (const side of [-REACH, REACH])
    assert.ok((l.x + side - ball.x) ** 2 + (l.y - ball.y) ** 2 + (l.z - ball.z) ** 2 <= ball.w + 1e-6);
  fires.refresh(plotOf(), flat);
  assert.equal(ball.w, 0, "at once, for a homestead put away is not aimed again");
});

test("hands warm by a fire, from its side, not through a wall, and cool when it is gone", () => {
  const fires = candlelit(new MeshLambertMaterial()), torch = snapPiece("torch", 1, 1, 0), at = piecePoint(torch);
  const hands = new DirectionalLight(), camera = new PerspectiveCamera();
  const stand = (x: number, plot = plotOf(torch)) => {
    camera.position.set(x, 1.7, at.z); // looks along -z, so +x is to the right
    camera.updateMatrixWorld();
    fires.refresh(plot, flat);
    fires.aim(camera.position, 1);
    warmHands(hands, camera);
    return hands.intensity;
  };
  const near = stand(at.x - 1.5), far = stand(at.x - 4);
  assert.ok(near > far && far > 0 && hands.position.x > 0.5, `${near} ${far}`);
  stand(at.x + 1.5);
  assert.ok(hands.position.x < -0.5, "from the left with the fire on the left");
  assert.equal(stand(at.x + REACH + 1), 0);
  assert.ok(stand(at.x + 3) > 0);
  assert.equal(stand(at.x + 3, plotOf(torch, snapPiece("wall", at.x + 1, at.z, 1))), 0, "a wall between");
  assert.equal(stand(at.x + 1.5, plotOf()), 0);
  stand(at.x + 1.5);
  fires.dispose();
  warmHands(hands, camera);
  assert.equal(hands.intensity, 0, "nor by a homestead that has been left");
});
