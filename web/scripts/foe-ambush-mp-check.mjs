// EN-02 two-player check (veyrmarch.ff.perception): one client runs the Mire's foes, the other only sees what it is sent.
// A croc lying in wait must lie sunk for both, bubble and surface for both, and still be sunk for whoever takes over the
// land when the first player leaves it. Runs against a temporary local realm; no outside requests.
//   npm run mp:build && node scripts/foe-ambush-mp-check.mjs [--shots <folder>]
import { join } from "node:path";
import { launch, newPlayer, sleep, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
/** a croc's post in the Mire, zone-local */
const KEY = "mc1", POST = [60, 10];

const stack = await startStack();
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [960, 540], renderEvery: 12 };
const croc = async (p) => (await p.V("mobs")).find((m) => m.key === KEY);
const shot = async (p, name) => {
  if (!shots) return;
  await p.V("renderMin", 1);
  await p.frames(3);
  await p.page.screenshot({ path: join(shots, `${name}.png`) });
  await p.V("renderMin", 12);
};
/** Notes every change of the croc's state on a client's own frames. */
const watch = (p) => p.page.evaluate((key) => {
  const log = (window.__croc = []);
  let last = "";
  const tick = () => {
    const m = window.__veyr.mobs().find((q) => q.key === key);
    const s = !m ? "gone" : m.under ? (m.rise > 0 ? "rising" : "sunk") : m.st;
    if (s !== last) log.push({ s: (last = s), t: Date.now() });
    requestAnimationFrame(tick);
  };
  tick();
}, KEY);
const seen = (p) => p.page.evaluate(() => window.__croc);

try {
  const a = await newPlayer(session, "Fen");
  const b = await newPlayer(session, "Rowan", { code: a.code });
  for (const p of [a, b]) {
    await p.page.evaluate(() => localStorage.setItem("veyrmarch.ff.perception", "1"));
    await p.V("god", true);
  }
  // Fen first, so Fen runs the land; both stand well outside the 6 m reach
  check((await a.teleport("mire", POST[0], POST[1] - 20)).ok, "Fen stands in the Mire");
  check((await until(async () => (await a.online()).runner)).ok, "Fen runs the Mire's foes");
  check((await until(async () => (await croc(a))?.under, { timeout: 60000 })).ok, "the croc lies sunk for Fen");
  check((await b.teleport("mire", POST[0] + 1.6, POST[1] - 9)).ok, "Rowan stands 9 m from it");
  await b.V("face", 0);
  check((await until(async () => { const o = await b.online(); return !o.runner && o.mobs.find((m) => m.key === KEY)?.puppet; })).ok, "Rowan only sees what Fen sends");
  await sleep(2500);
  const [ra, rb] = [await croc(a), await croc(b)];
  check(ra.under && ra.rise === 0, `still sunk for Fen (${ra.st})`);
  check(rb.under && rb.rise === 0, `and sunk for Rowan (${rb.st}, under ${rb.under})`);
  check(!rb.shown, "and nothing of it is drawn on Rowan's screen");
  await shot(b, "1-viewer-waiting");

  // Rowan walks into its reach: the runner springs it on Rowan, and Rowan must get the whole tell
  await watch(a);
  await watch(b);
  if (shots) await b.V("renderMin", 1);
  await b.V("teleport", (await croc(b)).x + 1.2, (await croc(b)).z - 5, "mire");
  await b.V("face", 0);
  if (shots && (await until(async () => (await croc(b)).rise > 0, { timeout: 8000, every: 30 })).ok) await b.page.screenshot({ path: join(shots, "2-viewer-bubbling.png") });
  check((await until(async () => { const m = await croc(b); return !m.under && m.st !== "idle"; }, { timeout: 30000 })).ok, "it surfaces and comes for Rowan");
  if (shots) await b.page.screenshot({ path: join(shots, "3-viewer-risen.png") });
  await b.V("renderMin", 12);
  const [la, lb] = [await seen(a), await seen(b)];
  const line = (l) => l.map((e, i) => `${e.s}${i ? ` +${((e.t - l[0].t) / 1000).toFixed(2)}s` : ""}`).join(" > ");
  console.log(`     Fen:   ${line(la)}\n     Rowan: ${line(lb)}`);
  const order = lb.map((e) => e.s).slice(0, 3);
  check(order[0] === "sunk" && order[1] === "rising" && order[2] !== "sunk" && order[2] !== "idle", `Rowan sees sunk, rising, then up, with no dip back under (${order.join(", ")})`);
  const tell = lb[1]?.s === "rising" && lb[2] ? (lb[2].t - lb[1].t) / 1000 : 0;
  check(tell >= 0.8, `Rowan gets the warning before it is up (${tell.toFixed(2)} s; the runner's is 1.35 s)`);

  // back to rest, then Fen leaves: Rowan takes over a croc that is already lying in wait
  await b.teleport("mire", POST[0] + 1.6, POST[1] - 40);
  check((await until(async () => { const [x, y] = [await croc(a), await croc(b)]; return x?.under && y?.under && !x.rise && !y.rise; }, { timeout: 120000, every: 500 })).ok, "once left alone it goes home and sinks again for both");
  await a.teleport("over", 0, 0);
  check((await until(async () => (await b.online()).runner, { timeout: 45000 })).ok, "Rowan takes over the Mire");
  await sleep(1500);
  const after = await croc(b);
  check(after.under && after.st === "idle", `the croc is still lying in wait (${after.st}, under ${after.under})`);
  for (const p of [a, b]) check(p.errors.length === 0, `${p.name}: no page errors (${p.errors.slice(0, 2).join("; ")})`);
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
