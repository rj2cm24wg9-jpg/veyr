import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
assert.ok(out, "Pass --out with a screenshot directory outside the repository");
mkdirSync(out, { recursive: true });
const mobile = process.argv.includes("--mobile");
const key = arg("key", "KeyE");
assert.ok(["KeyE", "Enter", "Space"].includes(key) && (!mobile || key === "KeyE"));
const kind = mobile ? "mobile" : key === "KeyE" ? "desktop" : key;
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  width: mobile ? 740 : 800, height: mobile ? 390 : 450, touch: mobile,
  quality: "low", query: "?bench=1&fixed=1&hold=1&batchSteps=1", seed: 1, serviceWorkers: "block",
});
const { page, V } = h;
const prompt = page.locator(".vm-prompt");
const flint = () => V("nodes", "flint").then((nodes) => nodes.find((n) => n.id === "flint_0"));
const count = (items, id) => items.reduce((sum, entry) => sum + (entry.startsWith(id + ":") ? Number(entry.split(":")[1]) : 0), 0);
async function press() {
  if (!mobile) {
    if (key !== "KeyE") {
      await prompt.focus();
      assert.ok(await prompt.evaluate(el => el === document.activeElement && el.tagName === "BUTTON"));
    }
    return page.keyboard.press(key);
  }
  const point = await prompt.evaluate((button) => {
    const rect = button.getBoundingClientRect();
    const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
    return button.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  });
  assert.ok(point, "the touch prompt is visible and can receive input");
  await page.touchscreen.tap(point.x, point.y);
  return point;
}
const step = (frames) => V("step", frames);
async function until(label, check) {
  for (let n = 0; n < 16; n++) {
    if (await check()) return;
    await step(8);
  }
  throw new Error(`${label}: ${await V("prompt")}`);
}
const ready = (label) => until(label, async () => (await V("prompt")).startsWith(label));
const snap = (name) => page.screenshot({ path: join(out, `${kind}-${name}.png`), timeout: 90000 });

try {
  console.log(`${kind}: entering Single Player`);
  await h.enter("Terrain Overflow");
  console.log(`${kind}: entered Single Player`);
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
  await step(8);
  await press();
  await step(45);
  await until("one flint yield spent and gather finished", async () => (await V("state")).action === "none" && (await flint()).left === node.left - 1);
  console.log(`${kind}: depleted one yield at 40 material units without changing inventory`);
  assert.deepEqual((await V("state")).items, before);

  await V("teleport", start.x + 1.5, start.z - 1.2, "over");
  await V("face", Math.atan2(-1.5, 1.2), 0.5);
  await ready("Pick up 1 × Flint");
  await step(8);
  const announcement = page.locator('.vm-prompt-announcement[aria-live="polite"][aria-atomic="true"]');
  assert.equal(await announcement.textContent(), "Pick up 1 × Flint");
  await snap("overflow-prompt");
  const pickupPoint = await press();
  await until("one flint credited and prompt cleared", async () =>
    count((await V("state")).items, "mat_flint") === count(before, "mat_flint") + 1 && !(await V("prompt")).startsWith("Pick up"));
  assert.doesNotMatch(await announcement.textContent(), /Pick up 1 × Flint/);
  const claimed = (await V("state")).items;
  assert.equal(count(claimed, "mat_stone"), 40);
  assert.equal(count(claimed, "mat_flint"), count(before, "mat_flint") + 1);
  if (mobile) {
    assert.equal(await prompt.filter({ hasText: "Pick up 1 × Flint" }).count(), 0);
    await page.touchscreen.tap(pickupPoint.x, pickupPoint.y);
  }
  else await page.keyboard.press(key);
  await step(8);
  assert.deepEqual((await V("state")).items, claimed);
  assert.equal((await flint()).left, node.left - 1);
  await snap("claimed-once");
  console.log(`${kind}: real ${mobile ? "touch prompt" : key} pickup credited exactly one Flint and removed the prompt`);
  assert.deepEqual(h.errors.filter((e) => !e.includes("404") && !e.includes("ERR_CONNECTION_REFUSED")), []);
} finally {
  await h.browser.close();
}
