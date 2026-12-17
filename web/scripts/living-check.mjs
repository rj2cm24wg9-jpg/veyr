// LIVING-01 gameplay check: a hungry wolf stalks prey with no player near, the prey runs from it,
// a catch leaves a carcass the wolf feeds beside, and the player can take what is left.
//   node scripts/living-check.mjs --url http://127.0.0.1:4173/ [--out dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, page, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const shot = (name) => (out ? page.screenshot({ path: join(out, `living-${name}.png`) }) : null);
const wild = () => V("wild", "over");

try {
  await h.enter("Warden");
  console.log("in play");
  await V("god", true);
  // stand well outside any wolf's sight (30 m) but inside the range animals are simulated in
  const all0 = await wild();
  const wolves = all0.filter((m) => m.k === "wolf" && m.alive);
  const w = wolves.find((m) => m.key === "w7") ?? wolves[0];
  await V("teleport", w.x - 48, w.z, "over");
  await settle(20);
  for (const x of wolves) await V("hungry", x.key);
  const seen = new Set();
  const preySeen = new Set();
  let fed = null;
  for (let i = 0; i < 240 && !fed; i++) {
    await settle(15);
    const now = await wild();
    for (const m of now) {
      if (m.k === "wolf") seen.add(m.ws);
      else if (m.why === "hunted") preySeen.add(m.k);
    }
    fed = now.find((m) => m.k === "wolf" && m.ws === "feed") ?? null;
    if (i % 5 === 0) console.log(`  t${i}: wolves ${now.filter((m) => m.k === "wolf").map((m) => `${m.key}:${m.ws}/${m.why}`).join(" ")}`);
    // a failed hunt leaves a wolf waiting; keep them keen for the length of the check
    if (i % 20 === 19) for (const x of wolves) await V("hungry", x.key);
  }
  check(seen.has("stalk"), `a hungry wolf stalks prey with no player near (${[...seen].join(", ")})`);
  check(preySeen.size > 0, `prey run from the wolf (${[...preySeen].join(", ") || "none ran"})`);
  check(!!fed, "a wolf catches its prey and feeds");
  if (fed) {
    const now = await wild();
    const body = now.filter((m) => m.k !== "wolf" && !m.alive && m.carcass).sort((a, b) => Math.hypot(a.x - fed.x, a.z - fed.z) - Math.hypot(b.x - fed.x, b.z - fed.z))[0];
    check(!!body && Math.hypot(body.x - fed.x, body.z - fed.z) < 4, `the kill lies beside the feeding wolf (${body?.k})`);
    await V("teleport", fed.x + 9, fed.z, "over");
    await V("aim", fed.x, fed.z);
    await settle(30);
    await shot("wolf-feeds");
    let guards = false;
    for (let i = 0; i < 40 && !guards; i++) {
      await settle(10);
      const wn = (await wild()).find((m) => m.key === fed.key);
      guards = wn.why === "guarding its kill" || ["chase", "tell", "active", "recover"].includes(wn.st);
    }
    check(guards, "the wolf turns on a player who comes for its kill");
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
