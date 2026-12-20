import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "w02-evidence");
const url = arg("url", "http://127.0.0.1:5192/");
mkdirSync(out, { recursive: true });

async function verify(width, height, touch) {
  const label = touch ? "mobile" : "desktop";
  const h = await open({ url, width, height, touch, seed: 41, query: "?bench=1&w02=1&weather=zone",
    storage: { "veyrmarch.view": '{"first":true,"bob":0}' } });
  const { V, page } = h;
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(8);
      clearInterval(timer);
    }, 50);
  });
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 });
  const state = () => V("state");
  const stats = () => V("excavation");
  const aim = (yaw, pitch) => V("face", yaw, pitch);
  const frameStats = async () => {
    await V("renderMin", 1);
    await wait(() => Object.values(window.__veyr.excavation().passes).some((pass) => pass.calls > 0));
    return stats();
  };
  const walk = async (yaw, x) => {
    await aim(yaw, 0.45);
    await page.keyboard.down("KeyW");
    try {
      await wait(({ x, yaw }) => yaw > 0 ? window.__veyr.state().x > x : window.__veyr.state().x < x, { x, yaw });
    } finally {
      await page.keyboard.up("KeyW");
    }
    await h.settle(10);
  };
  const costs = [];
  const cut = async (count) => {
    await V("wield", "wpn_stone_pick");
    await wait(() => window.__veyr.prompt() === "Excavate rock");
    await V("press", "interact");
    await wait((n) => window.__veyr.excavation().edits.length === n && window.__veyr.state().action === "none", count);
    costs.push((await stats()).rebuildMs);
    return (await stats()).edits.at(-1);
  };
  try {
    console.log(label, "entering Single Player");
    await h.enter("Quarry");
    console.log(label, "entered Single Player");
    await V("god", true);
    await V("teleport", -69, 21, "over");
    await V("setHour", 15);
    await aim(Math.PI / 2, 1.51);
    const baseline = await state();
    await wait(() => window.__veyr.prompt() === "Equip a Stone Pick to excavate");
    await V("press", "interact");
    assert.equal((await stats()).edits.length, 0, "bare hands cannot excavate");
    await V("teleport", -71, 21, "over");
    await aim(Math.PI / 2, 0.58);
    const before = await frameStats();
    await V("renderMin", 8);
    await V("teleport", -69, 21, "over");
    await aim(Math.PI / 2, 1.51);
    assert.deepEqual(await cut(1), [-35, 10, 0]);
    assert.deepEqual(await cut(2), [-35, 10, 1]);
    assert.deepEqual(await cut(3), [-35, 10, 2]);
    console.log(label, "three downward cuts");
    assert.ok((await state()).y < baseline.y - 1.4, "feet follow the excavated shaft floor");
    await aim(Math.PI / 2, 0.47);
    const side = await cut(4);
    assert.deepEqual(side.slice(0, 2), [-34, 10], "sideways strike removes the adjoining column, not the floor");
    assert.ok(side[2] === 0 || side[2] === 1, "sideways strike carves one of the two shallow layers");
    console.log(label, "sideways cut", side);
    await V("teleport", -67, 21, "over");
    await aim(Math.PI / 2, 1.51);
    assert.deepEqual(await cut(5), [-34, 10, 1 - side[2]]);
    await V("teleport", -65, 21, "over");
    await aim(Math.PI / 2, 1.51);
    assert.deepEqual(await cut(6), [-33, 10, 0]);
    await V("teleport", -69, 21, "over");
    const pit = await state();
    await walk(Math.PI / 2, -67.65);
    const step = await state();
    assert.ok(step.y > pit.y + 0.25, "walking across the cut climbs a block");
    await walk(Math.PI / 2, -65.65);
    assert.ok((await state()).y > step.y + 0.25, "walking climbs the shallowest layer");
    await walk(Math.PI / 2, -63.65);
    const rim = await state();
    assert.ok(rim.y > step.y + 0.65, "walking steps out onto the original terrain");
    await V("teleport", -71, 21, "over");
    await aim(Math.PI / 2, 0.58);
    const after = await frameStats();
    await page.screenshot({ path: `${out}/${label}-cut.png`, timeout: 90000 });
    await V("renderMin", 8);
    await V("soloPlace");
    await h.settle(20);
    await h.enter("Quarry");
    assert.deepEqual((await stats()).edits, after.edits, "all saved blocks survived reload");
    const saved = await state();
    await V("teleport", -69, 21, "over");
    assert.ok((await state()).y < baseline.y - 1.4, "reloaded excavation still has floor collision");
    assert.equal(saved.mode, "play");
    assert.deepEqual(h.errors, []);
    console.log(`ok ${label}: pick gate, down, sideways, climb, reload; browser errors: []`);
    console.log(JSON.stringify({ label, before, after, rebuildMs: costs }));
  } finally {
    if (h.errors.length) console.error(label, "browser errors:", h.errors);
    await h.browser.close();
  }
}

await verify(1440, 900, false);
await verify(844, 390, true);
