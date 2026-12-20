import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const id = "grave_king";
const url = arg("url", "http://127.0.0.1:4173/");
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname), "use a local build");
const out = arg("out", "shots");
mkdirSync(out, { recursive: true });
const wait = { timeout: 180_000, polling: 100 };

for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 14, serviceWorkers: "block" });
  try {
    await h.ctx.route((u) => u.origin !== new URL(url).origin, (r) => r.abort());
    const boss = () => h.V("bossState", id);
    const during = (st, phase, tell, adds, clip) => h.page.waitForFunction(({ id, st, phase, tell, adds, clip }) => {
      const b = window.__veyr.bossState(id);
      return b?.st === st && b.phase === phase && b.encounter?.telegraph === tell && b.encounter.adds === adds &&
        (clip ? b.encounter.clip === clip : true);
    }, { id, st, phase, tell, adds, clip }, wait);
    const capture = async (name) => {
      await h.page.screenshot({ path: join(out, `b2-court-${tag}-${name}.png`), timeout: 120_000 });
      console.log(`ok ${tag}: ${name}`);
    };
    await h.enter("Court witness");
    await h.V("god", true);
    await h.V("teleport", 0, 40, "over");
    await h.page.waitForFunction(() => {
      const s = window.__veyr.state();
      return s.region === "hearthfen" && Math.abs(s.z - 40) > 5 && document.querySelector(".vm-banner")?.textContent.includes("THE MARCH MARKS YOU");
    }, null, wait);
    await h.page.waitForFunction(() => !document.querySelector(".vm-banner"), null, wait);
    await h.view("citadel", 0, 105, 0);
    assert.equal((await boss()).max, 2600);
    assert.equal(await h.V("rematch", id), true);

    const lowerTo = async (fraction) => {
      const target = Math.floor((await boss()).max * fraction);
      for (let i = 0; i < 24; i++) {
        const b = await boss();
        if (b.hp <= target) return;
        await h.V("strike", id, Math.min(250, b.hp - target));
        await h.settle(1);
      }
      assert.fail(`could not stage phase at ${fraction}: ${JSON.stringify(await boss())}`);
    };
    await during("tell", 1, true, 0, "1H_Melee_Attack_Slice_Diagonal");
    const offsets = await h.page.locator(".vm-boss-bar .pip").evaluateAll((pips) => pips.map((pip) => pip.style.left));
    assert.deepEqual(offsets, ["62%", "28%"], `${tag}: Grave King HUD marker offsets`);
    console.log(`ok ${tag}: HUD markers at ${offsets.join(" and ")}`);
    await capture("cleave-tell");
    await lowerTo(0.55);
    await during("rite", 2, true, 0, "Spellcast_Raise");
    await capture("phase-two-rite");
    await during("court", 2, false, 1, "Spellcast_Shoot");
    await capture("phase-two-guard");
    await lowerTo(0.23);
    await during("rite", 3, true, 0, "Spellcast_Raise");
    await capture("phase-three-rite");
    await during("tell", 3, true, 0, "2H_Melee_Attack_Chop");
    await capture("execution-tell");
    await lowerTo(0.1);
    await during("enrage", 3, true, 0, "Spellcast_Raise");
    await capture("last-oath-warning");
    await h.page.waitForFunction((id) => {
      const b = window.__veyr.bossState(id);
      return b?.phase === 4 && b.encounter.enraged;
    }, id, wait);
    await capture("enraged");
    assert.deepEqual(h.errors, []);
    console.log(`ok ${tag}: base HP 2600; no browser errors`);
  } finally {
    await h.browser.close();
  }
}
