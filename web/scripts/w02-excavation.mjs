import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "w02-evidence");
const url = arg("url", "http://127.0.0.1:5192/");
mkdirSync(out, { recursive: true });

async function verify(width, height, touch, first) {
  const label = `${touch ? "mobile" : "desktop"}-${first ? "first" : "third"}`;
  if (arg("only", label) !== label) return;
  const measureOnly = process.argv.includes("--measure-only");
  const h = await open({ url, width, height, touch, seed: 41, serviceWorkers: "block", query: "?bench=1&w02=1&weather=zone&tier=low",
    storage: { "veyrmarch.view": JSON.stringify({ first, bob: 0 }) } });
  const { V, page } = h;
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(24);
      clearInterval(timer);
    }, 50);
  });
  const wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 30000 });
  const state = () => V("state");
  const stats = () => V("excavation");
  const aim = (yaw, pitch) => V("face", yaw, first || pitch <= 0.55 ? pitch : (pitch + 0.92 * 0.55) / 1.92);
  const interact = async () => {
    if (touch) {
      const box = await page.locator(".vm-prompt").boundingBox();
      assert.ok(box, "touch interaction control is visible");
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    }
    else await V("press", "interact");
  };
  const frameStats = async () => {
    await V("renderMin", 1);
    await h.settle(12);
    assert.equal((await V("benchFrame")).tier, "low");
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
  // the save itself checks the equipped pick, so the character has to own the one it swings
  const arm = async (def) => {
    if (!(await state()).items.some((i) => i.startsWith(def + ":"))) await V("give", def, 1);
    await V("equipOwned", def);
  };
  const paid = async (def) => (await state()).items.reduce((n, i) => i.startsWith(def + ":") ? n + Number(i.split(":")[1]) : n, 0);
  const costs = [];
  const cut = async (count) => {
    await arm("wpn_stone_pick");
    await wait(() => window.__veyr.prompt() === "Excavate rock");
    await interact();
    try {
      await wait((n) => window.__veyr.excavation().edits.length === n && window.__veyr.state().action === "none", count);
    } catch (error) {
      console.error(label, "cut", count, "prompt", await V("prompt"), "state", await state(), "edits", (await stats()).edits);
      throw error;
    }
    costs.push((await stats()).rebuildMs);
    return (await stats()).edits.at(-1);
  };
  try {
    console.log(label, "entering Single Player");
    await h.enter("Quarry");
    console.log(label, "entered Single Player");
    assert.equal(await page.getByRole("button", { name: "First-person view" }).getAttribute("aria-pressed"), String(first));
    await V("god", true);
    await V("teleport", -71, 21, "over");
    await V("setHour", 15);
    await aim(Math.PI / 2, 0.58);
    const before = await frameStats();
    console.log(JSON.stringify({ label, uncutLow: before.passes }));
    if (process.argv.includes("--attribute")) {
      const { byCat, byOwner, heaviest: draws } = await V("attribution", 2000);
      const heaviest = draws.slice(0, 12);
      const props = draws.filter((row) => row.pass === "main" && row.cat === "prop")
        .sort((a, b) => b.calls - a.calls);
      console.log(JSON.stringify({ label, byCat, byOwner, heaviest, props }));
    }
    if (process.argv.includes("--screenshots")) await page.screenshot({ path: `${out}/${label}-uncut.png`, timeout: 90000 });
    if (measureOnly) {
      assert.deepEqual(h.errors, []);
      return;
    }
    await V("renderMin", 24);
    await V("teleport", -69, 21, "over");
    await V("setHour", 15);
    await aim(Math.PI / 2, 1.51);
    const baseline = await state();
    await wait(() => window.__veyr.prompt() === "Equip a Stone Pick to excavate");
    await interact();
    assert.equal((await stats()).edits.length, 0, "bare hands cannot excavate");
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
    await V("teleport", -63, 21, "over");
    await aim(Math.PI / 2, 1.51);
    assert.deepEqual(await cut(7), [-32, 10, 0], "cut joins the adjoining column across the chunk seam");
    await page.waitForFunction(() => window.__veyr.state().items.includes("mat_stone:7"), null, { timeout: 30000 });
    assert.equal(await paid("mat_stone"), 7, "seven rock cuts pay seven stone");
    await V("teleport", -71, 21, "over");
    await aim(Math.PI / 2, 0.58);
    const after = await frameStats();
    await page.screenshot({ path: `${out}/${label}-cut.png`, timeout: 90000 });
    await V("renderMin", 24);
    const deny = async (edits) => {
      await V("teleport", -61, 21, "over");
      await aim(Math.PI / 2, 1.51);
      await wait(() => window.__veyr.prompt() === "This ground is protected.");
      await interact();
      await h.settle(6);
      assert.deepEqual((await stats()).edits, edits, "protected return lane rejects excavation");
    };
    await deny(after.edits);
    await V("soloPlace");
    await h.settle(20);
    await h.enter("Quarry");
    assert.deepEqual((await stats()).edits, after.edits, "all saved blocks survived reload");
    assert.equal(await paid("mat_stone"), 7, "the stone survived reload with them");
    const saved = await state();
    await V("teleport", -69, 21, "over");
    assert.ok((await state()).y < baseline.y - 1.4, "reloaded excavation still has floor collision");
    await aim(Math.PI / 2, 0);
    await wait(() => window.__veyr.prompt() === "Climb out of the starter cut");
    await interact();
    await wait(() => Math.abs(window.__veyr.state().x + 73) < 0.5);
    const landing = await state();
    assert.ok(Math.abs(landing.y - (await V("ground", landing.x, landing.z)).y) < 0.05, "backup exit lands on intact terrain");
    await arm("wpn_stone_pick");
    await deny(after.edits);
    assert.equal(saved.mode, "play");
    assert.deepEqual(h.errors, []);
    console.log(`ok ${label}: pick gate, down, sideways, seam, climb, reload, backup exit, protection before and after reload; browser errors: []`);
    console.log(JSON.stringify({ label, before, after, rebuildMs: costs }));
  } finally {
    if (h.errors.length) console.error(label, "browser errors:", h.errors);
    await h.browser.close();
  }
}

for (const first of [true, false]) {
  await verify(1440, 900, false, first);
  await verify(844, 390, true, first);
}
