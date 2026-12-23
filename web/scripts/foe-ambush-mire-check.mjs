// EN-02 gameplay check in the Mire itself: its own croc (mc1) and drowned (md3), not test foes. With veyrmarch.ff.perception
// on they lie sunk, bubble for a second as you come within 6 m, then surface and go for you; with it off (how players have
// it) they stand at their posts and never sink.
//   node scripts/foe-ambush-mire-check.mjs --url http://127.0.0.1:4173/ [--flag 0] [--shots <folder>]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { patientEnter } from "./lib/patient-enter.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const on = arg("flag", "1") !== "0";
const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const h = await open({ url: "x", width: 960, height: 540, quality: "low", storage: { "veyrmarch.ff.perception": on ? "1" : "0" } });
const { V, page, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const shot = (name) => (shots ? page.screenshot({ path: join(shots, `${on ? "on" : "off"}-${name}.png`) }) : null);
const foe = async (key) => (await V("mobs")).find((m) => m.key === key);

try {
  await patientEnter(h, `${url}?bench=1&fixed=1`, "Warden");
  await V("god", true);
  for (const [key, kind, x, z] of [["mc1", "croc", 60, 10], ["md3", "drowned", 30, 40]]) {
    await h.view("mire", x, z - 22, 0, 12);
    await settle(60);
    const calm = await foe(key);
    check(calm?.k === kind, `${kind} ${key} is at its post in the Mire`);
    // walk its idle time out: it sinks once it is home and at rest
    for (let i = 0; on && i < 20 && !(await foe(key)).under; i++) await settle(15);
    const rest = await foe(key);
    check(rest.under === on, on ? `${kind}: lies sunk with nobody near` : `${kind}, flag off: stands in plain sight`);
    // 9 m off: outside its reach either way
    await V("teleport", rest.x, rest.z - 9, "mire");
    await V("face", 0, 0.25);
    await settle(30);
    const near = await foe(key);
    if (on) check(near.under && near.rise === 0, `${kind}: still sunk and silent with prey 9 m off`);
    check(near.shown === !on, on ? `${kind}: and nothing of it is drawn` : `${kind}, flag off: its body is drawn`);
    await shot(`${kind}-1-waiting`);
    await V("teleport", near.x, near.z - 4.5, "mire");
    await V("face", 0, 0.25);
    const trace = [];
    for (let f = 0; f < 150; f += 6) {
      await settle(6);
      const m = await foe(key);
      if (!m) break;
      trace.push({ t: (f + 6) / 60, under: m.under, st: m.st, rise: m.rise, shown: m.shown });
      if (trace.length === 7) await shot(`${kind}-2-tell`);
    }
    await shot(`${kind}-3-up`);
    console.log(`  ${kind}: ${trace.map((s) => `${s.t.toFixed(1)}s ${s.under ? `under(${s.rise.toFixed(2)})` : s.st}`).join(", ")}`);
    if (on) {
      const up = trace.find((s) => !s.under);
      check(trace.some((s) => s.under && s.rise > 0), `${kind}: bubbles before it shows`);
      check(!!up && up.t >= 1 && up.t <= 1.8, `${kind}: surfaces between 1 and 1.8 s (${up?.t.toFixed(2)})`);
    } else check(trace.every((s) => !s.under), `${kind}, flag off: never under`);
    check(trace.filter((s) => !s.under).every((s) => s.shown), `${kind}: its body is drawn whenever it is up`);
    check(trace.some((s) => !s.under && s.st !== "idle" && s.st !== "return"), `${kind}: goes for the player`);
  }
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
