import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
assert.ok(out, "Pass --out with a screenshot directory outside the repository");
mkdirSync(out, { recursive: true });
const mobile = process.argv.includes("--mobile");
const kind = mobile ? "mobile" : "desktop";
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: mobile ? 740 : 960, height: mobile ? 390 : 540, touch: mobile,
  quality: "low", query: "?bench=1", seed: 1, serviceWorkers: "block",
});
const { page, V } = h;
const prompt = page.locator(".vm-prompt");
const flint = () => V("nodes", "flint").then((nodes) => nodes.find((n) => n.id === "flint_0"));
const count = (items, id) => items.reduce((sum, entry) => sum + (entry.startsWith(id + ":") ? Number(entry.split(":")[1]) : 0), 0);
const press = async () => mobile ? prompt.tap({ timeout: 60000 }) : page.keyboard.press("KeyE");
const ready = (label) => page.waitForFunction((s) => window.__veyr.prompt().startsWith(s), label, { timeout: 60000 });
const snap = (name) => page.screenshot({ path: join(out, `${kind}-${name}.png`), timeout: 90000 });

try {
  console.log(`${kind}: entering Single Player`);
  await h.enter("Terrain Overflow");
  await V("god", true);
  await V("setHour", 10);
  await V("give", "mat_stone", 40);
  await V("give", "wpn_stone_knife", 1);
  const node = await flint();
  assert.ok(node?.left > 0, "gather node has a yield");
  const before = (await V("state")).items;
  assert.equal(count(before, "mat_stone"), 40);
  const start = { x: node.x, z: node.z - 1.5 };
  await V("teleport", start.x, start.z, "over");
  await V("face", 0, 0.29);
  await ready("Gather Flint");
  await press();
  await page.waitForFunction(({ id, left }) => {
    const v = window.__veyr;
    return v.state().action === "none" && v.nodes("flint").some((n) => n.id === id && n.left === left - 1);
  }, node, { timeout: 60000 });
  console.log(`${kind}: depleted one yield at 40 material units without changing inventory`);
  assert.deepEqual((await V("state")).items, before);

  await V("teleport", start.x + 1.5, start.z - 1.2, "over");
  await V("face", Math.atan2(-1.5, 1.2), 0.5);
  await ready("Pick up 1 × Flint");
  await snap("overflow-prompt");
  await press();
  await page.waitForFunction((n) => {
    const v = window.__veyr;
    const flint = v.state().items.filter((s) => s.startsWith("mat_flint:")).reduce((sum, s) => sum + Number(s.split(":")[1]), 0);
    return flint === n && !v.prompt().startsWith("Pick up");
  }, count(before, "mat_flint") + 1, { timeout: 60000 });
  const claimed = (await V("state")).items;
  assert.equal(count(claimed, "mat_stone"), 40);
  assert.equal(count(claimed, "mat_flint"), count(before, "mat_flint") + 1);
  if (mobile) assert.equal(await prompt.filter({ hasText: "Pick up 1 × Flint" }).count(), 0);
  else await page.keyboard.press("KeyE");
  await h.settle(3);
  assert.deepEqual((await V("state")).items, claimed);
  assert.equal((await flint()).left, node.left - 1);
  await snap("claimed-once");
  console.log(`${kind}: real ${mobile ? "touch prompt" : "KeyE"} pickup credited exactly one Flint and removed the prompt`);
  assert.deepEqual(h.errors.filter((e) => !e.includes("404") && !e.includes("ERR_CONNECTION_REFUSED")), []);
} finally {
  await h.browser.close();
}
