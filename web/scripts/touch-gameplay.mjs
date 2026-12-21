// Prep C: named touch gameplay regression — phone landscape, real pointer
// events only for the verbs under test (stick move, drag look, Attack button,
// prompt-button interact). Layout scripts prove phone sizes render and the
// map accepts taps; nothing proved a touch player can move, fight or open
// anything. Teleports/aim/god are setup only, as in smoke.mjs.
//   node scripts/touch-gameplay.mjs [--url http://127.0.0.1:4173/] [--out dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { createFlow, movedDistance } from "./lib/flow.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url, width: 844, height: 390, quality: "low", touch: true });
const { V, page } = h;
const flow = createFlow();
const check = flow.check;
// Bounded screenshot: can stall for minutes under SwiftShader (see save-reload.mjs).
const shot = (name) => (out ? page.screenshot({ path: join(out, `touch-${name}.png`), timeout: 60000 }).catch(() => null) : null);
// Same proven dispatch pattern as perspective-check.mjs phone branch.
const pointer = (type, id, x, y) =>
  page.locator(".vm-touch").dispatchEvent(type, { pointerId: id, pointerType: "touch", clientX: x, clientY: y, bubbles: true });

try {
  await h.enter("TouchGameplay");
  check((await V("state")).mode === "play", "touch: new solo character reaches the world at 844x390");
  await V("god", true);

  // Move + look together: left-half stick pushed up, right-half drag.
  const before = await V("state");
  const yaw0 = (await V("lock")).camYaw;
  await pointer("pointerdown", 11, 120, 300);
  await pointer("pointerdown", 12, 600, 180);
  await pointer("pointermove", 11, 120, 230);
  await pointer("pointermove", 12, 680, 195);
  await h.settle(30);
  await pointer("pointerup", 12, 680, 195);
  await pointer("pointercancel", 11, 120, 230);
  const moved = await V("state");
  check(movedDistance(before, moved) > 0.1, `touch: left stick moves the player (${movedDistance(before, moved).toFixed(2)}m)`);
  check(Math.abs((await V("lock")).camYaw - yaw0) > 0.1, "touch: right-half drag turns the camera");

  // Attack: the real Attack button (pointerdown/up), not __veyr.press.
  await V("teleport", -4, 72, "over");
  await h.settle(4);
  const wolf = () => V("zoneMobs", "over").then((ms) => ms.filter((m) => m.k === "wolf" && m.alive).sort((a, b) => Math.hypot(a.x + 4, a.z - 72) - Math.hypot(b.x + 4, b.z - 72))[0]);
  const w0 = await wolf();
  check(!!w0, "touch: a wolf is alive in the forest edge");
  let hurt = false;
  for (let i = 0; w0 && i < 12 && !hurt; i++) {
    const w = (await V("zoneMobs", "over")).find((m) => m.key === w0.key);
    if (!w || !w.alive || w.hp < w0.hp) { hurt = true; break; }
    await V("teleport", w.x, w.z - 1.3, "over");
    await V("aim", w.x, w.z);
    await page.locator(".vm-attack").dispatchEvent("pointerdown", { pointerId: 21, pointerType: "touch", bubbles: true });
    await page.locator(".vm-attack").dispatchEvent("pointerup", { pointerId: 21, pointerType: "touch", bubbles: true });
    await h.settle(20);
  }
  check(hurt, "touch: Attack button swing damages the wolf");
  await shot("wolf");

  // Interact: tap the on-screen prompt button at the mill cache (smoke's spot).
  const bagBefore = (await V("state")).items;
  const cache = (await V("finds")).find((f) => f.id === "c_over_mill");
  await V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  await h.settle(6);
  const prompt = await page.waitForSelector(".vm-prompt", { timeout: 30000 }).catch(() => null);
  check(!!prompt, "touch: interact prompt button appears at the mill cache");
  if (prompt) {
    await prompt.tap();
    await page.waitForFunction(() => window.__veyr.finds().find((f) => f.id === "c_over_mill").got, null, { timeout: 60000 }).catch(() => {});
    await page.waitForFunction((b) => JSON.stringify(window.__veyr.state().items) !== b, JSON.stringify(bagBefore), { timeout: 60000 }).catch(() => {});
    check((await V("finds")).find((f) => f.id === "c_over_mill").got, "touch: prompt tap opens the mill cache");
    check(JSON.stringify((await V("state")).items) !== JSON.stringify(bagBefore), "touch: cache adds to the bag");
    await shot("cache");
  }
} catch (e) { flow.fail("touch harness: " + e.message); }
flow.pageErrors(h.errors, h.blocked);
await h.browser.close();
process.exit(flow.exitCode);
