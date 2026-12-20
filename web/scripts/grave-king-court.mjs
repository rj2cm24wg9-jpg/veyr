import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const id = "grave_king";
const url = arg("url", "http://127.0.0.1:4173/");
const wait = { timeout: 180_000, polling: 100 };
for (const [width, height, touch] of [[1280, 720, false], [844, 390, true]]) {
  const tag = `${width}x${height}`;
  const h = await open({ url, width, height, touch, seed: 14, serviceWorkers: "block" });
  try {
    const boss = () => h.V("bossState", id);
    const save = (phase) => out && h.page.screenshot({ path: join(out, `grave-king-${tag}-${phase}.png`), timeout: 120_000 });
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
      for (let i = 0; i < 120 && (await boss()).hp > target; i++) {
        const b = await boss();
        await h.V("strike", id, Math.min(175, b.hp - target));
        await h.settle(2);
      }
      assert.ok((await boss()).hp <= target);
    };
    await h.page.waitForFunction((id) => window.__veyr.bossState(id)?.st === "tell", id, wait);
    await save("sword-tell");
    console.log(`ok ${tag}: 2600 base HP and sword telegraph`);
    await lowerTo(0.55);
    await h.page.waitForFunction((id) => {
      const b = window.__veyr.bossState(id);
      return b?.phase === 2 && b.adds === 1;
    }, id, wait);
    await save("royal-guard");
    console.log(`ok ${tag}: phase 2 summoned one live Royal Guard`);
    await lowerTo(0.2);
    await h.page.waitForFunction((id) => {
      const b = window.__veyr.bossState(id);
      return b?.phase === 3 && b.st === "rite" && b.adds === 0 && window.__veyr.hazards().some((hz) => hz.r === 2.5);
    }, id, wait);
    await save("last-court");
    const first = (await h.V("hazards")).find((hz) => hz.r === 2.5);
    assert.ok(first, "visible first pulse still active");
    await h.V("teleport", first.x + 4, first.z, "citadel");
    await h.page.waitForFunction(({ x, r }) => window.__veyr.hazards().some((hz) => hz.r === r && hz.x > x + 3), first, wait);
    await h.page.waitForFunction((id) => window.__veyr.bossState(id)?.st === "weak", id, wait);
    assert.deepEqual(h.errors, []);
    console.log(`ok ${tag}: enrage recalled the guard, second pulse tracked the new position, and the court opened a punish window`);
  } finally {
    await h.browser.close();
  }
}
