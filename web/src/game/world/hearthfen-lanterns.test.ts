import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BoxGeometry, BufferGeometry, Color, DirectionalLight, Group, Mesh, Points, Scene, ShaderMaterial, Vector3, Float32BufferAttribute } from "three";
import { NOTICE_TURN, OWN_HOME, homeLightsAt, homeTurn, wakeTurn, waking } from "../engine/home-windows.ts";
import { Colliders } from "./collide.ts";
import { FIRST, LAST, Round, buildLanterns, byHand, findPanes, inReach, walk } from "./hearthfen-lanterns.ts";
import { MARKET, buildMarket } from "./hearthfen-market.ts";
import { buildWell } from "./hearthfen-well.ts";
import type { Ctx } from "./props";

const village = () => {
  const ctx = { batch: { add() {} }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] } as unknown as Ctx;
  buildWell(ctx);
  buildMarket(ctx);
  return ctx;
};
const run = (r: Round, night: number, seconds: number) => { for (let t = 0; t < seconds; t += 0.05) r.step(night, 0.05); };

describe("the lantern round", () => {
  it("lights them one after another as night comes, and puts them out at dawn", () => {
    const r = new Round(8), counts: number[] = [];
    for (let n = 0; n <= 1.001; n += 0.01) { r.step(n, 0.05); counts.push(r.lit.filter(Boolean).length); }
    assert.equal(counts[0], 0);
    assert.equal(counts.at(-1), 8);
    counts.forEach((c, i) => assert.ok(!i || (c >= counts[i - 1] && c - counts[i - 1] <= 1), "one at a time"));
    run(r, 0, 2);
    assert.deepEqual([...r.level], Array(8).fill(0));
  });
  it("takes its place between the noticeboard's lantern and your window, at dusk and at dawn", () => {
    const [, board] = homeLightsAt(NOTICE_TURN), [mine] = homeLightsAt(homeTurn(OWN_HOME));
    assert.ok(board < FIRST && LAST < mine);
    const [, boardDawn] = homeLightsAt(wakeTurn(NOTICE_TURN)), [mineDawn] = homeLightsAt(wakeTurn(homeTurn(OWN_HOME)));
    assert.ok(boardDawn < FIRST && LAST < mineDawn);
    const r = new Round(8), order: number[] = [];
    r.step(1, 0.05);
    for (let n = 1; n >= 0; n -= 0.001) { const was = [...r.lit]; r.step(n, 0.05); was.forEach((on, i) => { if (on && !r.lit[i]) order.push(i); }); }
    assert.deepEqual(order, [7, 6, 5, 4, 3, 2, 1, 0], "at dawn the last lit goes out first");
  });
  it("is already burning for a player who arrives at night", () => {
    const r = new Round(3);
    r.step(1, 0.016);
    assert.deepEqual([...r.level], [1, 1, 1]);
  });
  it("two players at the same hour see the same round, however their frames fall", () => {
    const a = new Round(9), b = new Round(9);
    for (let n = 0; n < 0.4; n += 0.003) a.step(n, 0.016);
    for (let n = 0; n < 0.4; n += 0.05) b.step(n, 0.1);
    a.step(0.4, 0.1); b.step(0.4, 0.1);
    assert.deepEqual(a.lit, b.lit);
  });
  it("keeps what a hand did until the next dawn, then takes it back", () => {
    const r = new Round(4);
    run(r, 1, 2);
    r.toggle(1);
    run(r, 1, 5);
    assert.deepEqual([...r.level], [1, 0, 1, 1]);
    r.toggle(1);
    run(r, 1, 2);
    assert.equal(r.level[1], 1);
    r.toggle(1);
    run(r, 0, 2);
    run(r, 1, 2);
    assert.deepEqual(r.lit, [true, true, true, true]);
  });
  it("starts at the stall and wastes no steps", () => {
    assert.deepEqual(walk([{ x: 9, z: 0 }, { x: 1, z: 0 }, { x: 4, z: 0 }], { x: 0, z: 0 }).map((p) => p.x), [1, 4, 9]);
  });
});

describe("lanterns in the village", () => {
  it("every hung one can be reached from open ground", () => {
    const ctx = village();
    assert.equal(ctx.lamps.length, 8);
    ctx.lamps.forEach((p, i) => {
      let open = 0;
      for (let a = 0; a < 24; a++) {
        const at = { x: p.x + Math.sin((a * Math.PI) / 12) * 1.7, z: p.z + Math.cos((a * Math.PI) / 12) * 1.7 };
        if (!ctx.col.hit(at.x, at.z, 0.4) && inReach(at, ctx.lamps) >= 0) open++;
      }
      assert.ok(open >= 3, `lantern ${i}: ${open}`);
    });
  });
  it("a post lamp is not offered", () => {
    assert.equal(inReach({ x: 0, z: 0 }, [new Vector3(0, 2, 0.5)]), -1);
  });
  it("folds only its own glass away, and puts it back as it was", () => {
    const root = new Group(), g = new BoxGeometry(0.16, 0.25, 0.16).toNonIndexed().translate(1, 2, 3), house = new BoxGeometry(1, 1, 1).toNonIndexed();
    const all = new BufferGeometry().setAttribute("position", new Float32BufferAttribute([...house.getAttribute("position").array, ...g.getAttribute("position").array], 3));
    const mesh = new Mesh(all);
    mesh.name = "window";
    root.add(mesh);
    const was = [...all.getAttribute("position").array], [pane] = findPanes(root, [new Vector3(1, 2, 3)]);
    assert.equal(pane!.count, 36);
    pane!.show(false);
    assert.deepEqual([...all.getAttribute("position").array].slice(0, 108), was.slice(0, 108));
    assert.deepEqual([...all.getAttribute("position").array].slice(108, 111), [1, 2, 3]);
    pane!.show(true);
    assert.deepEqual([...all.getAttribute("position").array], was);
  });
  it("takes the halos' one draw over, and only burning lanterns lend the game a light", () => {
    const ctx = village(), all = ctx.lamps.length;
    ctx.glows.push({ x: 40, y: 1, z: 40, size: 5, color: 0xff8a30 }); // a hearth, always burning
    const mesh = buildLanterns(ctx, MARKET.stall), signs = new Group(), root = new Group(), scene = new Scene();
    root.add(signs.add(mesh));
    const geo = new BufferGeometry(), c = new Color(0xffb060), uI = { value: 0.15 };
    geo.setAttribute("position", new Float32BufferAttribute(ctx.glows.flatMap((g) => [g.x, g.y, g.z]), 3));
    geo.setAttribute("gcolor", new Float32BufferAttribute(ctx.glows.flatMap(() => [c.r, c.g, c.b]), 3));
    geo.setAttribute("gsize", new Float32BufferAttribute(ctx.glows.map((g) => g.size), 1));
    const halos = new Points(geo, new ShaderMaterial({ uniforms: { uScale: { value: 400 }, uI, uTime: { value: 0 } } }));
    scene.add(root, halos, new DirectionalLight());
    const frame = () => (mesh.onBeforeRender as unknown as (r: null, s: Scene) => void)(null, scene);
    Object.assign(globalThis, { document: { querySelector: () => null } });
    frame();
    assert.equal(mesh.geometry.instanceCount, 0, "nothing is drawn before it has reached the GPU");
    frame();
    assert.equal(halos.visible, false);
    assert.equal(mesh.geometry.instanceCount, all * 4 + ctx.glows.length);
    assert.equal(ctx.lamps.length, 0);
    uI.value = 1.25;
    const until = performance.now() + 5;
    while (performance.now() < until);
    frame();
    assert.equal(ctx.lamps.length, all);
    assert.equal(mesh.material.uniforms.uI, uI, "it follows the game's own night");
  });
  it("keeps each halo's own turn, so a dark window has none", () => {
    const ctx = village();
    ctx.glows.push({ x: 40, y: 1, z: 40, size: 2.2, color: 0xffa040 }); // a home window
    const mesh = buildLanterns(ctx, MARKET.stall), scene = new Scene(), geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(ctx.glows.flatMap((g) => [g.x, g.y, g.z]), 3));
    geo.setAttribute("gcolor", new Float32BufferAttribute(ctx.glows.flatMap(() => [1, 0.6, 0.2]), 3));
    geo.setAttribute("gsize", new Float32BufferAttribute(ctx.glows.map((g) => g.size), 1));
    geo.setAttribute("gturn", new Float32BufferAttribute(ctx.glows.map((_, i) => (i === ctx.glows.length - 1 ? 0.5 : -1)), 1));
    scene.add(new Points(geo, new ShaderMaterial({ uniforms: { uScale: { value: 400 }, uI: { value: 0.15 }, uTime: { value: 0 } } })));
    Object.assign(globalThis, { document: { querySelector: () => null } });
    const frame = () => (mesh.onBeforeRender as unknown as (r: null, s: Scene) => void)(null, scene);
    frame();
    frame();
    const turns = Array.from(mesh.geometry.getAttribute("turn").array.slice(0, mesh.geometry.instanceCount));
    assert.equal(turns.filter((t) => t === 0.5).length, 1);
    assert.equal(turns.at(-1), 0.5);
    assert.ok(turns.slice(0, -1).every((t) => t === -1), "everything else burns as before");
    assert.match(mesh.material.vertexShader, /haloOn\(litTurn\(turn\), uI\)/);
    assert.equal(mesh.material.uniforms.uWaking, waking, "the glass and its halo keep the same order");
  });
  it("lifts distant halos at night only, and never one whose own glass is dark", () => {
    const { vertexShader } = buildLanterns(village(), MARKET.stall).material;
    const lift = vertexShader.indexOf("power = max(power, 0.75 * far * flick * level)");
    assert.ok(lift > 0 && vertexShader.includes("smoothstep(18.0, 50.0, distance(at, cameraPosition)) * smoothstep(0.02, 0.1, night)"));
    assert.ok(vertexShader.indexOf("power *= haloOn(") > lift, "the window's own turn has the last word");
  });
  it("pools on the ground as soon as a lamp is lit, and not under one that is out", () => {
    const { vertexShader } = buildLanterns(village(), MARKET.stall).material;
    assert.match(vertexShader, /kind == 2\.0\) \{ power = max\(0\.55, 0\.8 \* night\) \* gust \* level \* haloOn\(litTurn\(turn\), uI\);/);
  });
  it("lays one pool under the noticeboard's lantern, lit with its glass", () => {
    const ctx = village(), board = { x: -3.4, y: 2.2, z: -16, size: 2.6, color: 0xffa040 };
    ctx.glows.push(board);
    const mesh = buildLanterns(ctx, MARKET.stall), scene = new Scene(), geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(ctx.glows.flatMap((g) => [g.x, g.y, g.z]), 3));
    geo.setAttribute("gcolor", new Float32BufferAttribute(ctx.glows.flatMap(() => [1, 0.6, 0.2]), 3));
    geo.setAttribute("gsize", new Float32BufferAttribute(ctx.glows.map((g) => g.size), 1));
    geo.setAttribute("gturn", new Float32BufferAttribute(ctx.glows.map((g) => (g === board ? NOTICE_TURN : -1)), 1));
    scene.add(new Points(geo, new ShaderMaterial({ uniforms: { uScale: { value: 400 }, uI: { value: 0.15 }, uTime: { value: 0 } } })));
    Object.assign(globalThis, { document: { querySelector: () => null } });
    const frame = () => (mesh.onBeforeRender as unknown as (r: null, s: Scene) => void)(null, scene);
    frame();
    frame();
    const spot = mesh.geometry.getAttribute("spot"), tone = mesh.geometry.getAttribute("tone"), turn = mesh.geometry.getAttribute("turn");
    const pools = Array.from({ length: mesh.geometry.instanceCount }, (_, i) => i).filter((i) => tone.getW(i) === 2 && turn.getX(i) === NOTICE_TURN);
    assert.equal(pools.length, 1);
    const [k] = pools;
    assert.ok(Math.abs(spot.getX(k) - board.x) < 1e-4 && Math.abs(spot.getZ(k) - board.z) < 1e-4);
    assert.ok(Math.abs(spot.getY(k) - 0.05) < 1e-4, "on the ground, not up at the lantern");
  });
  it("leaves the game's halos alone if it cannot find itself among them", () => {
    const mesh = buildLanterns(village(), MARKET.stall), scene = new Scene();
    (mesh.onBeforeRender as unknown as (r: null, s: Scene) => void)(null, scene);
    assert.equal(mesh.geometry.instanceCount, 0);
  });
});
