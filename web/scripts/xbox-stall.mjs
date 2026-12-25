// A loading screen that never ends must not be the end: the realm is made silent, and the player (SIMULATED
// controller, not a real console) is told where it stopped and can go on. Also counts what the title menu draws.
//   npm run mp:build && node scripts/xbox-stall.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";
import { startStack } from "./mp/driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: 8801, webPort: 4188 });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note ? "  " + note : ""}`); };
const until = async (fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };

const tv = await open({ url: stack.url, storage: { "veyrmarch.platform": "xbox", "veyrmarch.realm": "local" } });
try {
  await tv.page.addInitScript(() => {
    window.__veyrStallMs = 6000;
    window.__veyrXbox = { shell: "0.1.6.0", model: "Xbox Series X (simulated)" };
    window.__pad = { index: 0, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
    navigator.getGamepads = () => [window.__pad];
    // the save's tab lock is never answered: Single Player waits for ever
    Object.defineProperty(navigator, "locks", { value: { request: () => new Promise(() => {}) } });
  });
  await tv.page.goto(stack.url); await tv.page.waitForSelector(".vm-title");
  await tap(tv.page, /^Single Player/);
  check("single player is left waiting", await until(async () => !!(await tv.page.$(".vm-wait"))));
  const box = () => tv.page.evaluate(() => document.querySelector('.vm-qr[aria-label="Loading is taking too long"]')?.textContent ?? "");
  const said = await until(box, 30000);
  check("after a while it says so, and where", /Opening your worlds.*frames\/s.*shell 0\.1\.6\.0/.test(said ?? ""), said?.slice(-160));
  await tv.page.screenshot({ path: `${out}/stall.png` });
  const press = async (b) => { for (const down of [true, false]) { await tv.page.evaluate(([b, down]) => { window.__pad.buttons[b] = { pressed: down, value: down ? 1 : 0 }; }, [b, down]); await tv.page.waitForTimeout(600); } };
  await press(1);
  check("B keeps waiting, on the same screen", !(await box()) && !!(await tv.page.$(".vm-wait")));
  check("and it asks again later", await until(box, 30000));
  await tv.page.evaluate(() => (window.__before = true));
  await press(0).catch(() => {}); // the page reloads under the button
  check("A starts the game again", await until(() => tv.page.evaluate(() => !window.__before && !!document.querySelector(".vm-title"))));
} catch (e) { check("ran to the end", false, String(e).slice(0, 300)); await tv.page.screenshot({ path: `${out}/stall-stop.png` }).catch(() => {}); }
console.log(`${results.filter(Boolean).length}/${results.length} (simulated controller, local realm)`);
await tv.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
