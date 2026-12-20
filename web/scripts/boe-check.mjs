import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open, OX, tap } from "./lib/harness.mjs";

const out = arg("out", "/home/ubuntu/evidence/boe");
const url = arg("url", "http://127.0.0.1:4173/");
const baseline = process.argv.includes("--baseline");
const mobile = process.argv.includes("--mobile");
const label = baseline ? "base" : mobile ? "mobile" : "desktop";
mkdirSync(out, { recursive: true });

const h = await open({
  url, width: mobile ? 844 : 1440, height: mobile ? 390 : 900,
  touch: mobile, seed: 41, query: "?bench=1&fixed=1&hold=1&batchSteps=1&weather=zone",
});
const { V, page } = h;
const boss = () => V("bossState", "boe");
const step = (n) => V("step", n);
const waitFor = async (test, label, tries = 120) => {
  for (let i = 0; i < tries; i++) {
    const b = await boss();
    if (test(b)) return b;
    await step(10);
  }
  assert.fail(label + ": " + JSON.stringify(await boss()));
};
const camera = async (first) => {
  if ((await V("perspective")).first !== first) {
    if (mobile) await tap(page, "First-person view");
    else await page.keyboard.press("KeyV");
  }
  assert.equal((await V("perspective")).first, first);
};
const shot = async (name) => {
  await V("renderMin", 1);
  await step(2);
  const { tier, passes } = await V("benchFrame");
  const totals = Object.values(passes).reduce((a, p) => [a[0] + p.calls, a[1] + p.tris], [0, 0]);
  assert.equal(tier, "low");
  assert.ok(totals[0] > 0, "rendered a Low frame");
  await V("renderMin", 1000000);
  console.log(label, name, JSON.stringify({ tier, totals, passes }));
  if (!baseline) await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 });
};

try {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      if (!window.__veyr) return;
      window.__veyr.renderMin(1000000);
      if (window.__veyr.state().mode === "play") {
        void window.__veyr.step(30);
        clearInterval(timer);
      }
    }, 50);
  });
  await h.enter("Kennel");
  console.log(label, "entered");
  assert.ok(await V("loadZone", "kennel"));
  await V("teleport", OX.kennel, 108, "kennel");
  await V("face", 0, 0.15);
  await camera(false);
  await V("rematch", "boe");
  await V("god", true);
  await waitFor((b) => b?.st === "play", "waiting for introductory play");
  await shot("third-play");
  await waitFor((b) => ["idle", "recover"].includes(b?.st), "waiting for combat");
  let b = await boss();
  await V("strike", "boe", Math.ceil(b.max * 0.36));
  b = await waitFor((b) => b?.phase === 2 && b.st === "phase", "waiting for collar phase");
  await camera(true);
  await V("face", Math.atan2(b.x - OX.kennel, b.z - 108), 0.12);
  await shot("first-collar");
  assert.equal((await V("perspective")).first, true);
  if (!baseline) {
    await waitFor((b) => ["idle", "recover"].includes(b?.st), "waiting for collar recovery");
    b = await boss();
    await V("strike", "boe", b.hp - Math.floor(b.max * 0.31));
    await waitFor((b) => b?.st === "divetell", "waiting for airborne dive");
    await camera(false);
    await V("face", 0, 0.10);
    await shot("third-dive");
    b = await waitFor((b) => b?.st === "land", "waiting for grounded punish");
    await V("strike", "boe", Math.ceil((b.hp - Math.floor(b.max * 0.14)) / 1.3));
    b = await waitFor((b) => b?.st === "divetell", "waiting for enraged dive");
    assert.ok(b.hp > 0 && b.hp / b.max <= 0.15, "enraged health range");
    await shot("third-enrage");
  }
  assert.deepEqual(h.errors, []);
  console.log(`ok ${label}; browser errors: ${JSON.stringify(h.errors)}`);
} finally {
  await h.browser.close();
}
