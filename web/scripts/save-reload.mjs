// Prep C: named save / reload / Continue regression — the small, fast version of
// the reload buried inside smoke.mjs, so the known no-Continue failure family
// gets its own signal instead of a 40-minute smoke timeout.
//   node scripts/save-reload.mjs [--url http://127.0.0.1:4173/] [--out dir]
// Flow: new solo character → teleport to a distinctive spot → write position →
// reload → re-enter through Single Player → Continue/Play must reach play with
// position, zone and bag restored. Re-entry is bounded (~2 min); missing the
// bound is reported as the no-Continue signature, not a generic harness error.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { createFlow, bagEqual, nearPosition } from "./lib/flow.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page } = h;
const flow = createFlow();
const check = flow.check;
// Bounded: Playwright screenshots can stall for minutes on this page under
// SwiftShader (baseline capture, 21 Dec); a screenshot must never eat the step.
const shot = (name) => (out ? page.screenshot({ path: join(out, `save-reload-${name}.png`), timeout: 60000 }).catch(() => null) : null);
const inPlay = () => page.evaluate(() => window.__veyr?.state?.().mode === "play").catch(() => false);

try {
  await h.enter("SaveReload");
  check(await inPlay(), "save-reload: new solo character reaches the world");
  await V("god", true);

  // Distinctive spot away from spawn, same proven coordinates smoke uses.
  // Record where the player actually stands before saving: first preview run
  // (21 Dec) restored (-7.4, -11.3), ~10 m from the teleport target, with
  // Continue/zone/bag all correct — landing drift or restore relocation is
  // indistinguishable unless the pre-save position is in the log. Assert
  // restore fidelity against the saved position; smoke keeps the stricter
  // target assertion in CI.
  await V("teleport", 1.5, -16, "over");
  await h.settle(4);
  const before = await V("state");
  const bagBefore = before.items;
  console.log(`save-reload: pre-save position (${before.x.toFixed(1)}, ${before.z.toFixed(1)}), teleport target (1.5, -16)`);
  check(await V("soloPlace"), "save-reload: position is written to the device's world");
  // The solo DB writes beside the frames; smoke's proven settle is 8s.
  await page.waitForTimeout(8000);
  await shot("before-reload");

  // Reload and re-enter by hand with a bound, so a missing Continue/Play path
  // fails by name. h.enter() would retry for ~7.5 minutes before throwing.
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await h.click("^Single Player");
  let reached = false;
  for (let i = 0; i < 80 && !reached; i++) {
    reached = await inPlay();
    if (!reached) {
      (await h.click("^(Continue|Play)$")) || (await h.click("^(New Character|New World|Create)"));
      await page.waitForTimeout(1500);
    }
  }
  check(reached, "save-reload: Continue/Play after reload reaches play (no-Continue signature if FAIL)");
  if (reached) {
    await h.settle(4);
    const s = await V("state");
    check(s.zone === "over", `save-reload: zone restored after reload (${s.zone})`);
    check(nearPosition(s, before.x, before.z, 3), `save-reload: position restored after reload (${s.x.toFixed(1)}, ${s.z.toFixed(1)} vs saved ${before.x.toFixed(1)}, ${before.z.toFixed(1)})`);
    check(bagEqual(s.items, bagBefore), "save-reload: bag restored after reload");
    await shot("reloaded");
  }
} catch (e) { flow.fail("save-reload harness: " + e.message); }
flow.pageErrors(h.errors, h.blocked);
await h.browser.close();
process.exit(flow.exitCode);
