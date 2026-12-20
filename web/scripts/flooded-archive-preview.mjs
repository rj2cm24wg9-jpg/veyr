import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const mobile = arg("viewport", "desktop") === "mobile";
const viewport = mobile ? "mobile" : "desktop";
const out = arg("out", "/tmp/flooded-archive-preview");
const url = arg("url", "http://127.0.0.1:5188/dev/flooded-archive.html?probe");
mkdirSync(out, { recursive: true });
const h = await open({
  url,
  width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile,
});
const { page } = h;
page.setDefaultTimeout(15000);
const read = () => page.evaluate(() => window.archivePreview.state());
const step = n => page.evaluate(frames => window.archivePreview.step(frames), n);
const click = id => page.locator("#" + id).click();
const shot = name => page.screenshot({ path: join(out, `${viewport}-${name}.png`) });
const move = async (key, n) => {
  await page.keyboard.down(key);
  await step(n);
  await page.keyboard.up(key);
  await step(1);
};
const guard = () => page.keyboard.down("k");
const align = async () => {
  await click("mirror-west");
  await click("mirror-east");
};
const onset = async name => {
  let state = await read();
  assert.equal(state.warning, null, "observation starts before the warning");
  for (let i = 0; i < 320 && !state.warning; i++) {
    await step(1);
    state = await read();
  }
  assert.equal(state.warning?.name, name);
  assert.equal(state.warningLeft, state.warning.tell, "observed the onset");
  return state.warning;
};
const land = async (warning, elapsedFrames = 0) => {
  await step(Math.round(warning.tell * 60) - elapsedFrames - 1);
  assert.deepEqual((await read()).warning, warning, "footprint locked until impact");
  await step(1);
  const state = await read();
  assert.equal(state.warning, null);
  assert.ok(Math.abs(state.lastWarningElapsed - warning.tell) < 1e-6);
  console.log(`${viewport}: ${warning.name} ${state.lastWarningElapsed.toFixed(3)}s from onset`);
  return state;
};

try {
  await page.goto(url);
  await page.waitForFunction(() => window.archivePreview);
  await align();
  await shot("dry-reflection");
  await move("a", 43);
  await move("w", 59);
  await click("page-0");
  assert.equal((await read()).carried, false);
  await page.getByRole("status").filter({ hasText: "A false page dissolves" }).waitFor();
  await move("d", 43);
  await click("page-1");
  assert.equal((await read()).carried, true);
  await move("w", 15);
  await click("press");
  assert.equal((await read()).pinned, true);

  await click("retry");
  await align();
  await move("w", 33);
  let warning = await onset("Quill Cut");
  await guard();
  assert.equal((await land(warning)).playerHp, 153);
  await page.keyboard.up("k");
  warning = await onset("Quill Cut");
  await step(Math.round(warning.tell * 60) - 9);
  await guard();
  assert.equal((await land(warning, Math.round(warning.tell * 60) - 9)).playerHp, 153);
  await page.getByRole("status").filter({ hasText: "Parried!" }).waitFor();
  await page.keyboard.up("k");
  warning = await onset("Quill Cut");
  await step(Math.round(warning.tell * 60) - 9);
  await click("dodge");
  assert.equal((await land(warning, Math.round(warning.tell * 60) - 9)).playerHp, 153);
  await step(24);

  await click("retry");
  await align();
  await move("w", 72);
  await click("page-1");
  await click("press");
  assert.equal((await read()).pinned, true);
  for (let i = 0; i < 4; i++) {
    await click("strike");
    await step(25);
  }
  assert.equal((await read()).phase, 2);
  if ((await read()).warning) await step(Math.ceil((await read()).warningLeft * 60));
  warning = await onset("Rising Ink");
  assert.equal(warning.disks.length, 3);
  await shot("rising-ink");
  await land(warning);
  await move("s", 48);
  await click("shelves");
  assert.equal((await read()).walkway, true);
  warning = await onset("Quill Cut");
  await land(warning);
  warning = await onset("Rising Ink");
  assert.equal(warning.disks.length, 2);
  await shot("dry-walkway");
  const hp = (await read()).playerHp;
  assert.equal((await land(warning)).playerHp, hp);
  await move("w", 35);
  for (let i = 0; i < 4; i++) {
    await click("strike");
    if (i < 3) await step(25);
  }
  assert.equal((await read()).phase, 3);
  await guard();
  await page.keyboard.up("k");
  await move("s", 1);
  for (const action of ["strike", "guard", "move"]) {
    warning = await onset(`Copied ${action}`);
    if (action === "strike") await shot("copied-strike");
    await land(warning);
  }
  assert.deepEqual((await read()).copied, ["strike", "guard", "move"]);
  assert.ok((await read()).exposed > 0);
  const remaining = (await read()).hp;
  for (let i = 0; i < 4; i++) {
    await click("strike");
    await step(25);
  }
  assert.ok(remaining > 0);
  assert.equal((await read()).hp, 0);
  await page.getByRole("status").filter({ hasText: "no rewards or progress are granted" }).waitFor();
  assert.deepEqual(h.errors, []);
  console.log(`PASS ${viewport}: false page, press, dodge/block/parry, ink, dry walkway, three-action copy, exposed binding and no payout`);
} finally {
  await h.browser.close();
}
