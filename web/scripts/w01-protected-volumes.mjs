import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, tap } from "./lib/harness.mjs";
import { PORTALS, toWorld } from "../src/game/data/zones.ts";
import { BONE_GATE, SPAWN } from "../src/game/world/layout.ts";
import { PROTECTION_MASK_VERSION, protectedVolumeIds } from "../src/game/world/protectedVolumes.ts";

const url = new URL(arg("url", "http://127.0.0.1:4173/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "use a local build");
const out = arg("out", "w01-protected-volume-shots");
mkdirSync(out, { recursive: true });
const portal = (id) => PORTALS.find((p) => p.id === id);
assert.equal(PROTECTION_MASK_VERSION, 5);

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const { browser, ctx, V, page, enter, errors } = await open({
    url: url.href, width, height, touch, seed: 41, serviceWorkers: "block",
    query: "?bench=1&fixed=1&hold=1&batchSteps=1",
  });
  const info = (line) => console.log(`ok ${tag}: ${line}`);
  const place = async (zone, x, z, yaw = 0, pitch = 0.15) => {
    const world = toWorld(zone, x, z);
    await V("teleport", world.x, world.z, zone);
    await V("face", yaw, pitch);
    await V("step", 4);
  };
  const waitZone = async (zone) => {
    const p = await page.evaluate(async (zone) => {
      const v = window.__veyr;
      for (let i = 0; i < 80; i++) {
        await v.step(6);
        const state = v.state();
        if (state.zone === zone && state.mode === "play") return state;
      }
      return v.state();
    }, zone);
    assert.equal(p.zone, zone, `expected ${zone}, got ${JSON.stringify(p)}`);
    assert.equal(p.mode, "play");
    return p;
  };
  const probe = async (zone, x, z, low, high) => {
    const edit = { min: [x - 0.2, low, z - 0.2], max: [x + 0.2, high, z + 0.2] };
    const points = new Map();
    protectedVolumeIds(zone, edit, (sx, sz) => {
      points.set(`${sx},${sz}`, toWorld(zone, sx, sz));
      return 0;
    });
    const [center, ...samples] = await page.evaluate((worldPoints) =>
      worldPoints.map(({ x, z }) => window.__veyr.ground(x, z).y),
    [toWorld(zone, x, z), ...points.values()]);
    const sampled = new Map([...points.keys()].map((key, i) => [key, samples[i]]));
    edit.min[1] += center;
    edit.max[1] += center;
    return protectedVolumeIds(zone, edit, (sx, sz) => {
      const h = sampled.get(`${sx},${sz}`);
      assert.ok(Number.isFinite(h), "expected a loaded terrain sample");
      return h;
    });
  };
  const switchView = async (first) => {
    if (touch) await tap(page, "First-person view");
    else await page.keyboard.press("v");
    await V("step", 24);
    const view = await V("perspective");
    assert.equal(view.first, first);
    assert.equal(view.atEye, first);
  };
  const shot = async (name) => {
    await V("renderMin", 1);
    await V("step", 3);
    await page.screenshot({ path: join(out, `w01-${tag}-${name}.png`), timeout: 90_000 });
    await V("renderMin", 40);
  };
  const use = async (label) => {
    assert.equal((await V("perspective")).prompt, label);
    if (touch) {
      const box = await page.locator("button.vm-prompt").boundingBox();
      assert.ok(box, "touch prompt is visible");
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    } else await page.keyboard.press("e");
  };

  try {
    await ctx.route((u) => u.origin !== url.origin, (r) => r.abort());
    info("entering a fresh solo world");
    const entering = enter("Anchor Survey");
    entering.catch(() => {});
    await page.locator(".vm-title").waitFor({ timeout: 120_000 });
    await V("renderMin", 40);
    await entering;
    const spawn = await V("state");
    assert.equal(spawn.zone, "over");
    assert.ok(Math.hypot(spawn.x - SPAWN.x, spawn.z - SPAWN.z) < 2);
    assert.ok((await probe("over", SPAWN.x, SPAWN.z, -1, -0.5)).includes("spawn:new-character"));

    const east = portal("over_kingdom");
    const nearRoad = { x: east.x - east.r - 2, z: east.z };
    await place(east.from, nearRoad.x, nearRoad.z, Math.PI / 2);
    assert.ok((await probe(east.from, nearRoad.x, nearRoad.z, -1, -0.5)).includes("route:hearthfen-kingsbridge"));
    assert.equal((await V("state")).flags.gate, false);
    info("Hearthfen spawn and east road sampled; staging beyond the unopened Green Gate");

    const entry = portal("kingdom_mine");
    assert.equal(await V("loadZone", entry.from), true);
    await V("setHour", 12);
    await place(entry.from, entry.x, entry.z - 2, 0, 0.22);
    assert.ok((await probe(entry.from, entry.x, entry.z, -1, -0.5)).includes("portal:kingdom_mine:entrance"));
    await shot("quarry-entrance-third");
    await use(entry.label);
    const arrival = await waitZone(entry.to);
    assert.ok(Math.hypot(arrival.x - toWorld(entry.to, entry.tx, entry.tz).x, arrival.z - entry.tz) < 1);
    assert.ok((await probe(entry.to, entry.tx, entry.tz, -1, -0.5)).includes("portal:kingdom_mine:arrival"));
    await switchView(true);
    await V("face", 0, 0.05);
    await shot("lanternvein-arrival-first");
    await switchView(false);
    const exit = portal("mine_kingdom");
    await place(exit.from, exit.x, exit.z + 1, Math.PI, 0.18);
    await use(exit.label);
    const returned = await waitZone(exit.to);
    assert.ok(Math.hypot(returned.x - toWorld(exit.to, exit.tx, exit.tz).x, returned.z - exit.tz) < 1);
    const west = portal("kingdom_over");
    await place(west.from, west.x + 1, west.z, -Math.PI / 2);
    await waitZone(west.to);
    info("Lanternvein entry, mine arrival, quarry return and west road back to the Overworld completed");

    const citadel = portal("waste_citadel");
    assert.equal(await V("loadZone", citadel.from), true);
    await place(citadel.from, 0, BONE_GATE.z - 12, 0, 0.16);
    const before = await V("state");
    assert.ok((await probe(citadel.from, 0, BONE_GATE.z - 5, -1.5, -0.75)).includes("route:bone-gate"));
    assert.deepEqual(await probe(citadel.from, 10, BONE_GATE.z - 5, -1.5, -0.75), []);
    assert.ok((await probe(citadel.from, BONE_GATE.x + 6, BONE_GATE.z, -3, -2.5)).includes("gate:bone:footing"));
    assert.ok((await probe(citadel.from, BONE_GATE.x + 6, BONE_GATE.z, 0.5, 1)).includes("gate:bone:post-base"));
    assert.ok((await probe(citadel.from, citadel.x, citadel.z, -2.8, -2.4)).includes("portal:waste_citadel:entrance"));
    const after = await V("state");
    for (const key of ["zone", "x", "y", "z", "items", "flags"]) assert.deepEqual(after[key], before[key]);
    await shot("bone-gate-third");
    await switchView(true);
    await V("face", 0, 0.02);
    await shot("bone-gate-first");
    info("Bone Gate support, approach and separate portal match sampled terrain; adjacent ground is unprotected");
    assert.deepEqual(errors, []);
    info("both camera modes captured; no browser errors");
  } finally {
    await browser.close();
  }
}
