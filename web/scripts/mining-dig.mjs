// Dig-anywhere mining in Single Player, in both views, on desktop and touch.
//   npx vite --host 127.0.0.1 --port 5192 --strictPort        (the dev server: it has the funding hook)
//   node scripts/mining-dig.mjs [--url ...] [--out dir] [--only desktop-first] [--screenshots]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "w02-evidence");
const url = arg("url", "http://127.0.0.1:5192/");
mkdirSync(out, { recursive: true });

const EAST = Math.PI / 2;
const START = [-70, 20];
const VILLAGE_SPOT = [12, 0];

async function verify(width, height, touch, first) {
  let SPOT = START;
  const label = `${touch ? "mobile" : "desktop"}-${first ? "first" : "third"}`;
  if (arg("only", label) !== label) return;
  const h = await open({ url, width, height, touch, seed: 41, serviceWorkers: "block", query: "?bench=1&weather=zone&tier=low",
    storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) } });
  const { V, page } = h;
  // software rendering is slow: draw rarely except when a frame is being looked at
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(60);
      clearInterval(timer);
    }, 50);
  });
  const dug = () => V("dug");
  const count = async () => (await dug()).blocks.length;
  const state = () => V("state");
  const face = async (yaw, pitch) => {
    const eyes = first || (await dug()).snug;
    await V("face", yaw, eyes || pitch <= 0.55 ? pitch : (pitch + 0.92 * 0.55) / 1.92);
    await h.settle(3);
  };
  /** Holds the dig button until a block changes; false when nothing does. */
  const hold = async (timeout = 90000) => {
    if (!(await dug()).target) return false; // nothing in view: no need to wait for it
    const n = await count();
    await V("press", "workDown");
    let changed = true;
    try {
      await page.waitForFunction((n) => window.__veyr.dug().blocks.length > n, n, { timeout });
    } catch {
      changed = false;
    }
    await V("press", "workUp");
    await h.settle(3);
    return changed;
  };
  /** Every block in view must give way to one hold, whatever lies on the floor. */
  const cut = async (pitch) => {
    await face(EAST, pitch);
    const { target } = await dug();
    if (process.argv.includes("--trace")) console.log("cut", pitch, JSON.stringify(target), await V("prompt"), JSON.stringify(await state().then((s) => [s.x, s.y, s.z, s.mode])));
    if (!target) return;
    const from = await dug();
    if (await hold()) return;
    const now = await dug();
    await shot("stuck");
    assert.fail(`one hold breaks ${target.cell}: ${JSON.stringify({ prompt: await V("prompt"), was: from.blocks.length, now: now.blocks.length, target: now.target, hud: now.hud, state: await state() })}`);
  };
  /** Holds forward until the state asked for is reached; a real obstacle runs out the time and fails the check after it. */
  const walk = async (there, arg) => {
    await page.keyboard.down("KeyW");
    await page.waitForFunction(there, arg, { timeout: 20000 }).catch(() => {});
    await page.keyboard.up("KeyW");
    await h.settle(3);
  };
  const shot = async (name) => {
    if (!process.argv.includes("--screenshots")) return;
    await V("renderMin", 1);
    await h.settle(3);
    await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 });
    await V("renderMin", 60);
  };
  const cost = async () => {
    await V("renderMin", 1);
    await h.settle(12);
    const { passes, triangles, rebuildMs } = await dug();
    await V("renderMin", 60);
    return { passes, triangles, rebuildMs };
  };
  try {
    await h.enter("Quarry");
    await V("god", true);
    await V("setHour", 15);
    await V("teleport", ...SPOT, "over");
    await h.settle(4);
    // Old hollows run through the deep rock, and falling into one is the game's own doing: take the first row that has
    // none under the shaft or the tunnel, so that this route is about digging.
    const row = await page.evaluate(([x, z]) => {
      const { groundIs } = window.__veyr, top = Math.floor(window.__veyr.state().y);
      const whole = (i, l, low, high) => { for (let j = low; j <= high; j++) if (!groundIs(i, j, l)) return false; return true; };
      for (const l of [0, 1, 2, 3, 4, 5, 6, 7, 8, -1, -2, -3, -4, -5, -6].map((d) => z + d)) {
        let clear = whole(x, l, top - 9, top - 3); // the shaft, then the tunnel with the floor under it
        for (let i = x + 1; clear && i <= x + 8; i++) clear = whole(i, l, top - 9, top - 6);
        if (clear) return l;
      }
      return null;
    }, SPOT);
    assert.ok(row !== null, "solid ground to dig in within fifteen rows");
    SPOT = [SPOT[0], row];
    await V("teleport", ...SPOT, "over");
    await h.settle(4);
    const top = (await state()).y;

    // by hand: soft ground gives way, rock names the pick it needs
    await V("teleport", SPOT[0], SPOT[1] - 10, "over");
    await h.settle(4);
    let by = 0;
    for (; by < 12; by++) {
      await face(EAST, 1.5);
      await h.settle(8);
      if (/needs .*Pick/.test(String(await V("prompt")))) break;
      assert.ok(await hold(), `a hand-dug block gives way (${by})`);
    }
    assert.ok(by >= 1 && by < 12, `bare hands dig soft ground and stop at rock (${by} blocks)`);
    assert.match(String(await V("prompt")), /needs .*Pick/, "the prompt names the pick");
    await V("press", "climbOut");
    await h.settle(12);

    // a pack with no room for more rubble: what the first block leaves lying must not stop the second
    await V("homesteadTestFund", [["mat_stone", 28]]);
    await V("teleport", SPOT[0], SPOT[1] - 14, "over");
    await h.settle(4);
    for (const pitch of [1.5, 0.95]) await cut(pitch);
    await V("teleport", ...SPOT, "over");
    await h.settle(4);

    await V("homesteadTestFund", [["wpn_iron_pick", 1], ["mat_wood", 4], ["mat_fibre", 4], ["mat_stone", 28]]); // rubble no longer fits: it heaps underfoot, and digging must carry on
    await page.keyboard.press("Digit1");
    await h.settle(4);
    const before = await cost();

    for (const pitch of [1.4, 0.75, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5]) await cut(pitch); // deep enough to pass under the roots of trees
    assert.ok((await count()) >= by + 4, "a shaft was cut downward");
    assert.ok((await state()).y < top - 2.5, "feet follow the shaft floor down");

    for (let step = 0; step < 6; step++) {
      for (const pitch of [0.05, 0.6]) await cut(pitch);
      const goal = Math.floor((await state()).x) + 1.6; // well into the block just opened
      await walk((x) => window.__veyr.state().x > x, goal);
      assert.ok((await state()).x > goal - 0.05, `step ${step} walks into the opened block (${(await state()).x.toFixed(2)}, wanted ${goal})`);
      if (process.argv.includes("--trace")) console.log("step", step, JSON.stringify(await state().then((s) => [s.x, s.y, s.z])), JSON.stringify((await dug()).target), await V("prompt"), JSON.stringify((await dug()).hud));
    }
    assert.ok((await state()).x > -63.9, "the tunnel runs east across the 16 m seam at x = -64");
    assert.ok((await dug()).snug, "the camera comes in under a roof");
    await face(EAST, 0.1);
    await shot("tunnel");

    await V("press", "climbOut");
    await page.waitForFunction((top) => window.__veyr.state().y > top - 1.2, top, { timeout: 60000 });
    assert.ok(!(await dug()).under, "climbing out ends on open ground");

    // one block down, then walk out over its edge: a single step is climbed. Inland of the shaft: the river bank to its
    // north lets nobody dig, and the row above may lie close to it.
    await V("teleport", SPOT[0], SPOT[1] - 5, "over");
    await h.settle(4);
    const rim = (await state()).y;
    await face(EAST, 1.5);
    assert.ok(await hold(), `a shallow block was cut (row ${SPOT[1]}, prompt: ${await V("prompt")})`);
    await h.settle(12);
    assert.ok((await state()).y < rim - 0.6, "standing in the cut");
    await walk((y) => window.__veyr.state().y > y, rim - 0.5);
    assert.ok((await state()).y > rim - 0.5, "walking steps back up onto the ground");
    await shot("surface");

    const kept = (await dug()).blocks;
    const after = await cost();

    await V("teleport", ...VILLAGE_SPOT, "over");
    await h.settle(4);
    await face(EAST, 1.4);
    assert.equal(await hold(6000), false, "the village ground cannot be dug");

    // the noticeboard stands on village ground: a pick in hand and a tilted camera must not hide its button
    await V("teleport", -2.1, -12.4, "over");
    await h.settle(4);
    await V("face", Math.PI, 0.6);
    await page.waitForFunction(() => /noticeboard/i.test(document.querySelector(".vm-nb-cluster")?.textContent ?? ""), null, { timeout: 30000 })
      .catch(async () => assert.fail(`the noticeboard can be read (prompt: ${await V("prompt")})`));

    await V("soloPlace");
    await h.settle(20);
    await h.enter("Quarry");
    await page.waitForFunction((n) => window.__veyr.dug().blocks.length === n, kept.length, { timeout: 60000 });
    assert.deepEqual((await dug()).blocks.map(String).sort(), kept.map(String).sort(), "every changed block survived the reload");

    assert.deepEqual(h.errors, []);
    console.log(`ok ${label}: pick gate, shaft, tunnel across the seam, climb out, step up, protected village, reload; page errors: none`);
    console.log(JSON.stringify({ label, blocks: kept.length, before, after }));
  } finally {
    if (h.errors.length) console.error(label, "browser errors:", h.errors);
    await h.browser.close();
  }
}

for (const first of [true, false]) {
  await verify(1440, 900, false, first);
  await verify(844, 390, true, first);
}
