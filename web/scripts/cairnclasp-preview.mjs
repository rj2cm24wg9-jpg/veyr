// Isolated solo proposal. No campaign or reward registration.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { CAIRNCLASP, cairnclaspMaxHp } from "../src/game/play/bosses/eliteCairnclaspProposal.ts";
import { toWorld } from "../src/game/data/zones.ts";

const url = new URL(arg("url", "http://127.0.0.1:5188/"));
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname));
const out = arg("out", "/tmp/cairnclasp-preview");
mkdirSync(out, { recursive: true });
const { zone, x, z } = CAIRNCLASP.arena;
const centre = toWorld(zone, x, z);

for (const [width, height, touch] of [[1280,720,false],[844,390,true]]) {
  const { page, browser, V, errors, enter } = await open({
    url: url.href, width, height, touch, seed: 41, serviceWorkers: "block",
    query: "?bench=1&fixed=1&hold=1&batchSteps=1&cairnclaspPreview=1",
  });
  try {
    await page.addInitScript(() => {
      const timer = setInterval(() => {
        if (!window.__veyr) return;
        window.__veyr.renderMin(24);
        clearInterval(timer);
      }, 50);
    });
    await enter("Counterweight");
    await V("renderMin", 1);
    await V("god", true);
    assert.equal(await V("spawnCairnclaspProposal"), false);
    assert.ok(await V("loadZone", zone), "build the destination before teleporting");
    await V("teleport", centre.x, centre.z - 4, zone);
    await V("setHour", 12);
    await V("face", 0, 0.2);
    await V("step", 5);
    const before = await V("state");
    assert.equal(await V("spawnCairnclaspProposal", 5), false);
    assert.equal(await V("spawnCairnclaspProposal", 4), true);
    assert.equal((await V("cairnclaspState")).hp, cairnclaspMaxHp(4));
    assert.equal(await V("spawnCairnclaspProposal"), true);
    const eye = page.getByRole("button", { name: "First-person view" });
    for (const first of [false,true]) {
      if ((await eye.getAttribute("aria-pressed")) !== String(first)) await eye.click();
      await V("face", 0, first ? 0.1 : 0.3);
      await V("step", 30);
      assert.equal(await eye.getAttribute("aria-pressed"), String(first));
      const state = await V("cairnclaspState");
      assert.equal(state.hp, CAIRNCLASP.hp);
      assert.equal(state.joint.length, 16);
      await page.screenshot({ path: join(out, width + (first ? "-first.png" : "-third.png")) });
    }
    assert.ok(await V("strikeCairnclaspProposal", CAIRNCLASP.hp));
    assert.equal((await V("cairnclaspState")).stage, "dead");
    assert.equal(await V("strikeCairnclaspProposal", 1), false);
    await V("step", 8);
    const after = await V("state");
    assert.deepEqual(after.items, before.items);
    assert.deepEqual(after.flags, before.flags);
    await V("teleport", 0, 0, "over");
    assert.equal(await V("cairnclaspState"), null);
    assert.deepEqual(errors, []);
    console.log("PASS", width, height, "arena gate, scaling, cameras, no payout, teardown");
  } finally {
    await browser.close();
  }
}
