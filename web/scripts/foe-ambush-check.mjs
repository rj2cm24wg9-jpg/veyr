// EN-02 gameplay check (veyrmarch.ff.perception): crocs and the drowned lie sunk at their post until prey comes within
// 6 m, then bubble for a full second (the tell) before they surface and go for it. Also times one line-of-sight check
// against the zone's real colliders, so the per-frame budget (LOS_PER_FRAME checks) can be held to 0.1 ms.
//   node scripts/foe-ambush-check.mjs --url http://127.0.0.1:4173/ [--flag 0]
// With --flag 0 (the flag off, as players have it until it is accepted) a croc stands at its post and springs at 5 m, as before.
// Needs the benchmark hooks (?bench=1) and a fixed 1/60 s step (?fixed=1); test foes never reach the realm.
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const on = arg("flag", "1") !== "0";
const h = await open({ url, width: 960, height: 540, quality: "low", query: "?bench=1&fixed=1", storage: { "veyrmarch.ff.perception": on ? "1" : "0" } });
const { V, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const SPOTS = [[-80, 180], [200, 180]];
let spot = 0;

/** Sets down four idle lurkers 8 m about the player, then steps the player to `near` m from the first and follows it. */
async function trial(kind, near) {
  const [x, z] = SPOTS[spot++];
  await V("teleport", x, z, "over");
  await V("setWeather", "clear");
  await V("setHour", 12);
  await settle(10);
  const before = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", kind, 4, 8, true);
  await settle(30);
  const ring = () => V("mobs").then((ms) => ms.filter((m) => !before.has(m.key) && m.k === kind));
  const at8 = await ring();
  const first = at8[0];
  const p = await V("state");
  const dx = first.x - p.x;
  const dz = first.z - p.z;
  const l = Math.hypot(dx, dz) || 1;
  await V("teleport", first.x - (dx / l) * near, first.z - (dz / l) * near, "over");
  const trace = [];
  for (let f = 0; f < 120; f += 6) {
    await settle(6);
    const m = (await ring()).find((q) => q.key === first.key);
    if (m) trace.push({ t: (f + 6) / 60, under: m.under, st: m.st, rise: m.rise });
  }
  const others = (await ring()).filter((q) => q.key !== first.key);
  console.log(`  ${kind}: at 8 m ${at8.map((m) => (m.under ? "under" : m.st)).join(" ")}`);
  console.log(`  ${kind}: stepped to ${near} m: ${trace.map((s) => `${s.t.toFixed(1)}s ${s.under ? `under(${s.rise.toFixed(2)})` : s.st}`).join(", ")}`);
  return { at8, trace, others };
}

try {
  await h.enter("Warden");
  await V("god", true);
  for (const kind of ["croc", "drowned"]) {
    const { at8, trace, others } = await trial(kind, 4);
    check(at8.length === 4, `${kind}: four test foes set down`);
    if (on) {
      check(at8.every((m) => m.under && m.st === "idle"), `${kind}: all lie sunk and still with prey 8 m off`);
      const firstUp = trace.find((s) => !s.under);
      check(trace.filter((s) => s.t <= 0.95).every((s) => s.under && s.st === "idle"), `${kind}: stays under, bubbling, for the first second`);
      check(!!firstUp && firstUp.t >= 1 && firstUp.t <= 1.8, `${kind}: surfaces between 1 and 1.8 s (${firstUp?.t.toFixed(2)})`);
      check(trace.some((s) => !s.under && s.st !== "idle" && s.st !== "return"), `${kind}: then goes for the player`);
      check(others.every((m) => m.under), `${kind}: the others (over 6 m off) stay sunk`);
    } else {
      check(at8.every((m) => !m.under), `${kind}, flag off: none sinks`);
      check(trace.every((s) => !s.under), `${kind}, flag off: never under`);
    }
  }
  const cost = await V("losCost", 20000);
  console.log(`  line of sight: ${(cost.ms * 1000).toFixed(2)} µs per check (${(cost.blocked * 100).toFixed(0)}% blocked); 12 a frame = ${(cost.ms * 12).toFixed(4)} ms`);
  check(cost.ms * 12 <= 0.1, `twelve line-of-sight checks a frame cost at most 0.1 ms (${(cost.ms * 12).toFixed(4)} ms)`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
