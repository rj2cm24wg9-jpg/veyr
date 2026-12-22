// Against a local preview: node scripts/open-world-loop.mjs --out /home/ubuntu/owl-shots --quality low --w 960 --h 540
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { makeBot } from "./e2e/bot.mjs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
if (!out) throw new Error("Pass --out with a screenshot directory outside the repository.");
mkdirSync(out, { recursive: true });
const width = Number(arg("w", "960")), height = Number(arg("h", "540")), quality = arg("quality", "low");
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width, height, quality, seed: 1,
  storage: { "veyrmarch.ff.homeTravel": "1" },
  query: "?bench=1&fixed=1&hold=1&batchSteps=1",
});
const { V, page } = h;
const gatherResults = [];
page.on("console", (message) => {
  const prefix = "[vm_gather] ";
  if (message.text().startsWith(prefix)) gatherResults.push(JSON.parse(message.text().slice(prefix.length)));
});
const { state, hold, stop, tapKey, count } = makeBot(h);
const snap = async (name) => {
  await h.settle(3);
  await page.screenshot({ path: join(out, name + ".png"), timeout: 60000 });
  console.log("ok " + name);
};
const step = (n) => V("step", n);
const visible = (locator) => locator.waitFor({ state: "visible", timeout: 30000 });
const arrived = (x, z) => page.waitForFunction(([x, z]) => {
  const s = window.__veyr.state();
  return s.mode === "play" && s.zone === "over" && Math.hypot(s.x - x, s.z - z) < 0.4;
}, [x, z], { timeout: 30000 });
const wood = async (id) => (await V("nodes", "wood")).find((n) => n.id === id);
const reportPosition = async (label) => {
  const { x, z, zone, mode, action } = await state();
  const status = await page.locator(".vm-toast, [role=status]").allTextContents();
  console.log(label, JSON.stringify({ x, z, zone, mode, action, status }));
};
const recall = page.getByRole("button", { name: "Home Stone · Recall", exact: true });
const clickRecall = async () => {
  await visible(recall);
  await recall.evaluate((button) => button.click());
};
const aim = async (x, z) => {
  const s = await state();
  await V("face", Math.atan2(x - s.x, z - s.z), 0.29);
  await step(2);
};

console.log(`HEADLESS SwiftShader · ${quality} · ${width}×${height}`);
try {
  await h.enter("Open World");
  const tree = await wood("wood_1");
  assert.equal(tree.left, 3);
  const next = await wood("wood_0");
  // Set the camera and start on the forest approach; the player walks the last leg.
  await V("setHour", 10);
  for (const [dx, dz] of [[0, -3.4], [3.4, 0], [0, 3.4], [-3.4, 0]]) {
    await V("teleport", tree.x + dx, tree.z + dz, "over");
    await aim(tree.x, tree.z);
    await hold("KeyW");
    for (let i = 0; i < 6 && !(await V("prompt")).startsWith("Chop tree"); i++) await step(4);
    await stop();
    if ((await V("prompt")).startsWith("Chop tree")) break;
  }
  const approach = await state();
  assert.match(await V("prompt"), /Chop tree · 3\/3/, `tree at ${tree.x},${tree.z}; player at ${approach.x},${approach.z}`);
  assert.ok(Math.hypot(approach.x - tree.x, approach.z - tree.z) <= 2.2, "walked into chopping range");
  const initialWood = count(await state(), "mat_wood");
  await snap("01-standing-tree");

  for (let left = 2; left >= 0; left--) {
    await tapKey("KeyE");
    assert.equal((await state()).action, "gather", `hit ${3 - left} did not start`);
    await step(38);
    const result = gatherResults[2 - left] ?? await new Promise((resolve) => {
      const onResult = () => { if (gatherResults[2 - left]) finish(); };
      const timer = setTimeout(finish, 30000);
      function finish() {
        clearTimeout(timer);
        page.off("console", onResult);
        resolve(gatherResults[2 - left]);
      }
      page.on("console", onResult);
    });
    const node = await wood(tree.id);
    console.log(`hit ${3 - left}:`, JSON.stringify({ result, node }));
    assert.equal(result?.node?.left, left);
    assert.equal(result.item, "mat_wood");
    assert.equal(Date.parse(result.node.regrow_at) - Date.parse(result.now), 75000);
    assert.equal(node.left, left);
    assert.equal(count(await state(), "mat_wood"), initialWood + 3 - left);
    if (left > 0) {
      for (let i = 0; i < 12 && (await state()).action === "gather"; i++) await step(8);
      assert.equal((await state()).action, "none");
      assert.match(await V("prompt"), new RegExp(`Chop tree · ${left}/3`));
      await snap(left === 2 ? "02-first-hit" : "03-second-hit");
    }
  }
  await step(10);
  await snap("04-tree-falling");
  await step(30);
  await V("teleport", tree.x - 2.8, tree.z, "over");
  await V("face", 1.12, 0.65);
  await step(12);
  await snap("05-stump");

  // Inject legacy-style excess materials, then verify live gathering sends yield to the ground.
  await V("teleport", next.x, next.z - 1.8, "over");
  await aim(next.x, next.z);
  assert.match(await V("prompt"), /Gather Wood/);
  await tapKey("KeyE");
  await tapKey("KeyI");
  assert.equal((await state()).action, "gather", "the Bag opened during the gather");
  await reportPosition("Before recall during gather:");
  await clickRecall();
  await arrived(16, -41.5);
  assert.equal((await state()).action, "none");
  assert.equal((await wood(next.id)).left, next.left);
  await reportPosition("Recall during gather:");
  await V("teleport", next.x, next.z - 1.8, "over");
  await aim(next.x, next.z);
  assert.equal(await V("soloPlace"), true, "the server shares the test teleport position");
  await V("give", "mat_stone", 41);
  const { x: gatherX, z: gatherZ, items: loaded } = await state();
  await tapKey("KeyE");
  assert.equal((await state()).action, "gather");
  await step(62);
  await page.waitForFunction(({ id, left }) => window.__veyr.nodes("wood").some((n) => n.id === id && n.left === left - 1), next);
  assert.deepEqual((await state()).items, loaded);
  await V("teleport", gatherX, gatherZ, "over");
  for (let i = 0; i < 12 && !(await V("prompt")).startsWith("Pick up 1 × Wood"); i++) await step(8);
  assert.equal(await V("prompt"), "Pick up 1 × Wood");
  await step(8);
  await visible(page.getByRole("button", { name: /Pick up 1 × Wood/ }));
  await snap("06-gather-overflow");
  await tapKey("KeyI");
  await visible(page.getByText(/^Carry weight \d+\/40 · Overloaded$/));
  await snap("07-overloaded-bag");

  // Use a real wolf's pursuit to open the combat gate, then try the same Bag button.
  await tapKey("Escape");
  const wolf = (await V("zoneMobs", "over")).find((m) => m.key === "w1");
  assert.ok(wolf?.alive);
  await V("god", true);
  await V("teleport", wolf.x, wolf.z - 4, "over");
  await aim(wolf.x, wolf.z);
  for (let i = 0; i < 20 && !(await V("zoneMobs", "over")).some((m) => m.key === wolf.key && m.st === "chase"); i++) await step(5);
  assert.ok((await V("zoneMobs", "over")).some((m) => m.key === wolf.key && m.st === "chase"), "wolf is in pursuit");
  await step(3);
  const before = await state();
  await tapKey("KeyI");
  await clickRecall();
  await visible(page.getByRole("status").filter({ hasText: "The Home Stone won't answer during combat." }));
  const refused = await state();
  assert.deepEqual([refused.mode, refused.x, refused.z], ["bag", before.x, before.z]);
  await reportPosition("Combat recall refused:");
  await snap("08-recall-refused-in-combat");

  // Leave the pursuer's simulation range and let recent combat expire.
  await tapKey("Escape");
  await V("teleport", 16, -68, "over");
  await step(300);
  await tapKey("KeyI");
  await reportPosition("Before home recall:");
  await clickRecall();
  try {
    await arrived(16, -41.5);
  } finally {
    await reportPosition("Home recall:");
  }
  await aim(16, -43);
  await visible(page.getByText("Home again.", { exact: true }));
  await snap("09-home-recall");
  // TODO(GP-building): deposit excess materials into the homestead chest here and verify bag and chest totals.

  assert.match(await V("prompt"), /Use the Homestead Waystone/);
  await tapKey("KeyE");
  const shrine = page.locator(".vm-craft").filter({ hasText: "Hearthfen bedroll" });
  const travel = shrine.getByRole("button", { name: "Travel", exact: true });
  await visible(travel);
  assert.ok(await travel.isEnabled(), "Hearthfen is a known destination");
  await travel.evaluate((button) => button.click());
  await arrived(-7.4, -9.8);
  await aim(-7.4, -11.3);
  await visible(page.getByText("The waystone brings you through.", { exact: true }));
  assert.deepEqual((await state()).items, loaded);
  await snap("10-back-to-discovered-shrine");
  assert.deepEqual(h.errors, []);
  console.log("PASS open-world loop (chest storage pending GP-building)");
} finally {
  await stop();
  await h.browser.close();
}
