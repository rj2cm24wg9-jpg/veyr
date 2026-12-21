import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const url = new URL(arg("url", "http://127.0.0.1:4182/"));
assert.ok(["localhost", "127.0.0.1"].includes(url.hostname), "run against a local test build");
const out = arg("out", "camera-mining-evidence");
mkdirSync(out, { recursive: true });
const baseline = process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const view = mobile ? "mobile" : "desktop";
const [width, height] = mobile ? [844, 390] : [1280, 720];
const { ctx, page, browser, V, errors } = await open({
  url: url.href, width, height, touch: mobile, seed: 17, quality: "medium",
  storage: { "veyrmarch.view": JSON.stringify({ first: false, fov: 72, sensitivity: 100, bob: 0 }) },
});
page.setDefaultTimeout(60000);
await ctx.addInitScript(() => {
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.id = "test-buffer";
    style.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important;transform-origin:0 0;transform:scale(8)}";
    document.head.append(style);
  });
  const throttle = () => window.__veyr ? window.__veyr.renderMin(1000000) : setTimeout(throttle, 30);
  throttle();
});
const frame = (n = 12) => V("step", n);
const perspective = () => V("perspective");
const copper = "seam_mine_copper_0";
const nodes = async () => (await V("mining")).nodes;
const left = async () => (await nodes()).find((n) => n.id === copper).left;
const aim = async (yaw) => { await V("face", yaw, 0.29); await frame(18); };
const touch = async (locator) => {
  const box = await locator.boundingBox();
  assert.ok(box, "touch control is visible");
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
};
const interact = async () => {
  if (mobile) await touch(page.locator("button.vm-prompt"));
  else await page.keyboard.press("e");
};
async function shot(name) {
  const buffer = (disabled) => page.evaluate((disabled) => {
    document.getElementById("test-buffer").disabled = disabled;
    window.dispatchEvent(new Event("resize"));
  }, disabled);
  await buffer(true);
  await V("renderMin", 1);
  await frame(2);
  await V("renderMin", 1000000);
  await page.screenshot({ path: `${out}/${view}-${name}.png`, scale: "css" });
  await buffer(false);
}
async function switchView(first) {
  if (mobile) await touch(page.getByRole("button", { name: "First-person view" }));
  else await page.keyboard.press("v");
  await frame();
  const state = await perspective();
  assert.equal(state.first, first);
  assert.equal(state.atEye, first);
  assert.equal(await page.locator(".vm-reticle").count(), Number(first));
}
async function dragAim(x) {
  const cdp = await ctx.newCDPSession(page);
  const point = (x) => ({ x, y: 125 });
  const start = 580;
  try {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point(start)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [point(start + x)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await frame();
  } finally {
    await cdp.detach();
  }
}
async function mineOne(label) {
  const before = await nodes();
  await interact();
  await frame(48);
  await page.waitForFunction(({ id, left }) => window.__veyr.mining().nodes.some((n) => n.id === id && n.left < left),
    { id: copper, left: before.find((n) => n.id === copper).left });
  const after = await nodes();
  assert.deepEqual(after.filter((n, i) => n.left !== before[i].left).map((n) => n.id), [copper]);
  console.log(`${view}: ${label} struck only ${copper}`);
}

try {
  url.search = "bench=1&tier=medium&fixed=1&hold=1&batchSteps=1";
  await page.goto(url.href, { waitUntil: "domcontentloaded" });
  await tap(page, /^Single Player/);
  await tap(page, "New Character");
  await page.getByPlaceholder("Name your character").fill("Orin");
  await tap(page, "Create");
  await tap(page, "Play");
  await tap(page, "New World");
  await tap(page, "Create");
  await page.waitForFunction(() => window.__veyr?.state().mode === "play");
  await V("give", "wpn_stone_pick", 1);
  await V("refresh");
  await frame();
  await page.locator(".vm-hot-slot[title='Stone Pick']").evaluate((button) => button.click());
  await page.waitForFunction(() => window.__veyr.perspective().weapon === "wpn_stone_pick");
  await V("loadZone", "mine");
  await V("teleport", 17000, 5, "mine");
  await frame();
  await page.waitForFunction(() => window.__veyr.mining().available);
  const seam = (await nodes()).find((n) => n.id === copper);
  assert.ok(seam, "the copper seam exists in the shipped mine");
  const side = Math.sign(seam.x - 17004);
  const x = seam.x - side * 2.3, z = seam.z - 1.1;
  const yaw = Math.atan2(side * 2.3, 1.1);
  await V("teleport", x, z, "mine");
  assert.ok(await V("soloPlace"));

  await aim(yaw + Math.PI);
  const rear = (await perspective()).prompt;
  console.log(`${view}: third-person facing away, prompt=${JSON.stringify(rear)}`);
  await shot("third-rear");
  if (baseline) {
    assert.match(rear, /Mine Copper/);
    await mineOne("third-person facing away");
  } else {
    assert.doesNotMatch(rear, /Mine Copper/);
    if (!mobile) { await page.keyboard.press("e"); await frame(48); }
    else assert.equal(await page.locator("button.vm-prompt").filter({ hasText: /Mine Copper/ }).count(), 0);
    assert.equal(await left(), seam.left);
  }

  await aim(yaw);
  assert.match((await perspective()).prompt, /Mine Copper/);
  await shot("third-target");
  await mineOne("third-person facing the seam");
  await switchView(true);
  await aim(yaw + (mobile ? 0.85 : Math.PI));
  assert.doesNotMatch((await perspective()).prompt, /Mine Copper/);
  assert.equal(await page.locator(".vm-reticle.ready").count(), 0);
  if (mobile) {
    const before = (await V("lock")).camYaw;
    await dragAim(164);
    assert.ok(Math.abs((await V("lock")).camYaw - before) > 0.5, "a touch drag moves camera yaw");
  } else await aim(yaw);
  assert.match((await perspective()).prompt, /Mine Copper/);
  assert.equal(await page.locator(".vm-reticle.ready").count(), 1);
  await shot("first-target");
  if (!baseline) await mineOne("first-person aimed at the seam");
  await switchView(false);

  await V("teleport", x, seam.z - 3, "mine");
  await aim(Math.atan2(side * 2.3, 3));
  assert.doesNotMatch((await perspective()).prompt, /Mine Copper/);
  assert.deepEqual(errors, []);
  console.log(`PASS ${view} ${baseline ? "baseline reproduction" : "P02 mining targeting"}`);
} finally {
  await browser.close();
}
