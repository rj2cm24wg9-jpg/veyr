// Hearthfen's evening in the real village: somebody is at the lanterns as they catch, everyone gets home, and pictures of it.
//   node scripts/npc-dusk.mjs --url http://127.0.0.1:4173/ --out /tmp/dusk --tag after --quality low --phone
//   --dawn: the morning instead: out of their doors one by one, lanterns put out, off to work
//   --noon: midday instead: work stops, they sit down to eat at the supper table, and go back
//   --before: only the pictures, for a build without the evening routine
// Software WebGL: pictures and counts only, never a frame rate.
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "/tmp/dusk"), tag = arg("tag", "now"), quality = arg("quality", "low"), url = arg("url", "http://127.0.0.1:4173/");
const phone = process.argv.includes("--phone"), before = process.argv.includes("--before");
mkdirSync(out, { recursive: true });
const h = await open({ url, ...(phone ? { width: 844, height: 390, dpr: 2, touch: true } : { width: 1280, height: 720 }), quality, seed: 7 });
const { page } = h;
// the realm puts the clock right on every heartbeat: hold the hour we want instead, before each frame
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__pin = null;
  window.requestAnimationFrame = (cb) => raf((t) => { if (window.__pin !== null) window.__veyr?.setHour?.(window.__pin); cb(t); });
  window.__pass = (sec) => { window.__veyr.setHour(window.__pin); window.__veyr.villagePass(sec); window.__pin = window.__veyr.weather().hour; };
  window.__until = (hour) => { while (window.__pin < hour) window.__pass(0.5); };
});
const pin = (hour) => page.evaluate((v) => { window.__pin = v; window.__veyr.setHour(v); }, hour);
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
async function enterOnce(name) {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  const did = new Set();
  for (let i = 0; i < 300; i++) {
    await page.waitForTimeout(600);
    const [mode, labels] = await page.evaluate(() => [window.__veyr.state().mode, [...document.querySelectorAll("button")].map((b) => b.textContent.trim())]);
    if (mode === "play") return h.settle(4);
    const press = async (key, re) => { if (!did.has(key)) { did.add(key); await tap(page, re); } };
    if (await page.$(".vm-creator:not(.vm-select) input")) {
      if (!did.has("made")) await page.fill(".vm-creator:not(.vm-select) input", name);
      await press("made", /^(Create|Wake in Hearthfen)$/);
    } else if (labels.includes("Create")) await press("world", /^Create$/);
    else if (labels.includes("Continue")) await press("continue", /^Continue$/);
    else if (labels.includes("New World")) await press("newworld", /^New World$/);
    else if (labels.includes("Play")) await press("play", /^Play$/);
    else if (labels.includes("New Character")) await press("newchar", /^New Character$/);
  }
  throw new Error("never reached play");
}
const shot = async (name) => { await page.addStyleTag({ content: ".vm-tip{visibility:hidden}" }); await page.screenshot({ path: `${out}/${tag}-${phone ? "phone" : "desk"}-${quality}-${name}.png` }); };
const look = (x, z, lx, lz, settleFrames = 5) => h.view("over", x, z, Math.atan2(lx - x, lz - z), undefined, { settleFrames });
try {
  await enterOnce("Watcher");
  if (process.argv.includes("--dawn")) await dawn();
  else if (process.argv.includes("--noon")) await noon();
  else await dusk();
  console.log("counts", JSON.stringify(await h.V("perf")));
  check(h.errors.length === 0, "no page errors " + h.errors.slice(0, 3).join(" | "));
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);

/** stand a few steps to one side of somebody, on open ground, looking at them */
async function beside(v, away, r = 3.2, settle = 1) {
  const [px, pz] = await page.evaluate(([v, away, r]) => {
    const a = Math.atan2(v.x - away[0], v.z - away[1]), V = window.__veyr;
    for (const k of [1.3, -1.3, 0.8, -0.8, 1.8, -1.8, 0, 2.6, -2.6]) {
      const at = (d) => [v.x + Math.sin(a + k) * d, v.z + Math.cos(a + k) * d];
      if ([2, 3, 4, 5, 6, 7, 8].every((d) => !V.solid(...at(d)))) return at(r);
    }
    return [v.x + Math.sin(a) * r, v.z + Math.cos(a) * r];
  }, [v, away, r]);
  // aim past their shoulder, so they are not behind the player
  const d = Math.hypot(v.x - px, v.z - pz) || 1;
  await look(px, pz, v.x + ((v.z - pz) / d) * 1.5, v.z - ((v.x - px) / d) * 1.5, settle);
}

async function noon() {
  const table = [9, -14.4], seated = (v) => v.clip === "sit" || v.clip === "eat";
  const who = () => h.V("villagers");
  // a new character is put by their bedroll a moment after they enter: go and stand by the table until that has happened
  const stand = async (x, z, settle = 3) => {
    for (let i = 0; i < 6; i++) {
      await look(x, z, table[0], table[1], settle);
      const at = await h.V("state");
      if (Math.hypot(at.x - x, at.z - z) < 0.6) return;
    }
    check(false, `could not stand at ${x}, ${z}`);
  };
  await pin(11);
  await h.settle(6);
  await stand(5, -16.4);
  if (before) { await page.evaluate(() => window.__until(12.8)); await stand(5, -16.4); await shot("eating"); return; }
  await page.evaluate(() => window.__until(11.9));
  check((await who()).every((v) => v.day === "out"), "everybody at work before noon");
  const said = new Set();
  let shown = 0;
  for (let i = 0; i < 60; i++) {
    const s = await page.evaluate(() => new Promise((ok) => { window.__pass(1); requestAnimationFrame(() => requestAnimationFrame(() => ok({ text: [...document.querySelectorAll(".vm-npc p")].map((e) => e.textContent), sat: window.__veyr.villagers().filter((v) => v.clip === "sit" || v.clip === "eat").length }))); }));
    for (const t of s.text) if (t) said.add(t);
    if (s.sat >= 2 && !shown++) { await stand(5, -16.4, 1); await shot("gathering"); }
  }
  await page.evaluate(() => { if (window.__pin < 12.85) window.__until(12.85); });
  await stand(5, -16.4, 5);
  const at = await who();
  console.log("noon", at.map((v) => `${v.id}:${v.x.toFixed(1)},${v.z.toFixed(1)}:${v.clip}:${v.day}`).join(" "));
  console.log("said", [...said].join(" | "));
  check(at.length > 0 && at.every((v) => v.day === "noon"), "everybody has stopped work");
  check(at.filter(seated).length >= 6, `sat down to eat: ${at.filter(seated).length}`);
  await shot("eating");
  await stand(7.2, -11.2, 5);
  await shot("table");
  check(said.size > 0, "somebody is heard to say something at midday");
  const b = await page.evaluate(() => { window.__until(14); return window.__veyr.villagers(); });
  check(b.every((v) => v.day === "out" && v.clip !== "sit" && v.clip !== "eat"), "everybody back at work by two " + b.map((v) => `${v.id}:${v.x.toFixed(1)},${v.z.toFixed(1)}:${v.clip}`).join(" "));
  check(b.every((v) => !(Math.hypot(v.x - table[0], v.z - table[1]) < 1)), "nobody left at the table");
}

async function dawn() {
  await pin(5);
  await look(-6, 1, -15, -1, 3);
  await page.evaluate(() => { window.__pass(1); window.__until(6.05); });
  await h.settle(3);
  if (before) {
    await pin(6.38); await h.settle(3); await shot("wake");
    await pin(6.75); await look(-1, -14, 2.5, 2, 3); await shot("morning");
    return;
  }
  check((await h.V("villagers")).every((v) => v.day === "in"), "everybody still indoors just before dawn");
  const doused = [], out = {};
  let was = new Set((await h.V("lampsLit")).map(String)), woke = false;
  console.log("burning before dawn", was.size);
  for (let i = 0; i < 100; i++) {
    const s = await page.evaluate(() => new Promise((ok) => {
      window.__pass(1);
      requestAnimationFrame(() => requestAnimationFrame(() => ok({ hour: window.__pin, lit: window.__veyr.lampsLit().map(String), who: window.__veyr.villagers() })));
    }));
    for (const v of s.who) if (v.day !== "in") out[v.id] ??= s.hour.toFixed(2);
    woke ||= s.who.some((v) => v.clip === "wake" && v.day !== "in");
    const now = new Set(s.lit);
    for (const l of was) if (!now.has(l)) {
      const [x, z] = l.split(",").map(Number), by = s.who.find((v) => v.clip === "light" && Math.hypot(v.x - x, v.z - z) < 1.6);
      doused.push(`${x.toFixed(1)},${z.toFixed(1)}@${s.hour.toFixed(3)} by ${by?.id ?? "-"}`);
    }
    was = now;
  }
  console.log("out", JSON.stringify(out));
  console.log("doused", doused.join(" | "));
  check(woke, "somebody stretches on a doorstep");
  check(doused.filter((d) => !d.endsWith("by -")).length >= 3, "somebody is reaching up at lanterns as they go out");
  // the same dawn again for the pictures: stand ready at a door, then at a lantern, and wait for it to happen
  const wait = (what, x, z) => page.evaluate(([what, x, z]) => {
    for (let i = 0; i < 900; i++) {
      window.__pass(0.1);
      const v = window.__veyr.villagers().find((q) => q.day === "up" && q.clip === what && Math.hypot(q.x - x, q.z - z) < 1.6);
      if (v) { window.__pass(what === "wake" ? 1.1 : 0.4); return v.id; }
    }
    return null;
  }, [what, x, z]);
  await pin(13); // a new day: the lanterns are all to do again
  await page.evaluate(() => window.__pass(0.1));
  await pin(5);
  await page.evaluate(() => { window.__pass(1); window.__until(6.05); });
  for (const [name, what, x, z, px, pz] of [["wake", "wake", -15.6, -0.6, -11.6, 0.6], ["dousing", "light", -5.4, -1.8, -9.2, 0.4]]) {
    const d = Math.hypot(x - px, z - pz);
    await look(px, pz, x + ((z - pz) / d) * 1.4, z - ((x - px) / d) * 1.4, 3);
    const who = await wait(what, x, z);
    check(!!who, `pictured ${name}: ${who}`);
    await shot(name);
  }
  await page.evaluate(() => { if (window.__pin < 7.2) window.__until(7.2); });
  await look(-1, -14, 2.5, 2, 3);
  await shot("morning");
  const v = await page.evaluate(() => { window.__until(7.9); return window.__veyr.villagers(); });
  check(v.every((q) => q.day === "out"), "everybody at work by eight " + v.map((q) => `${q.id}:${q.x.toFixed(1)},${q.z.toFixed(1)}:${q.clip}:${q.day}`).join(" "));
}

async function dusk() {
  if (process.argv.includes("--roster")) console.log("lamps", JSON.stringify(await h.V("lampsLit")));
  await pin(before ? 18.8 : 17.9);
  await look(2, -13, 4, -4);
  if (!before) {
    await page.evaluate(() => window.__until(18.5));
    // a second of the evening per frame, as the lanterns come on: who is at each one, and a picture of the first
    const caught = [];
    let was = new Set((await h.V("lampsLit")).map(String)), taken = false;
    for (let i = 0; i < 75; i++) {
      const s = await page.evaluate(() => new Promise((ok) => {
        window.__pass(1);
        requestAnimationFrame(() => requestAnimationFrame(() => ok({ hour: window.__pin, lit: window.__veyr.lampsLit().map(String), who: window.__veyr.villagers().filter((v) => v.clip === "light") })));
      }));
      for (const l of s.lit) if (!was.has(l)) {
        const [x, z] = l.split(",").map(Number), by = s.who.find((v) => Math.hypot(v.x - x, v.z - z) < 1.6);
        caught.push(`${x.toFixed(1)},${z.toFixed(1)}@${s.hour.toFixed(3)} by ${by?.id ?? "-"}`);
        if (by && !taken && caught.length > 1) {
          taken = true;
          await beside(by, [x, z]);
          await shot("lighting");
        }
      }
      was = new Set(s.lit);
    }
    console.log("caught", caught.join(" | "));
    check(caught.filter((c) => !c.endsWith("by -")).length >= 4, "somebody is reaching up at lanterns as they catch");
    check(taken, "pictured");
  } else await shot("lighting");
  await look(-1, -14, 2.5, 2, 2);
  if (!before) await page.evaluate(() => window.__until(19.4));
  else await pin(19.4);
  await h.settle(4);
  await shot("green");
  if (!before) {
    console.log("19.4h", (await h.V("villagers")).map((v) => `${v.id}:${v.day}`).join(" "));
    await h.V("teleport", 60, 0);
    const late = await page.evaluate(() => { window.__until(20.95); return window.__veyr.villagers().filter((v) => v.day !== "in"); });
    check(!late.length, "everybody home before night " + JSON.stringify(late));
    await pin(6.3);
    const v = await page.evaluate(() => { window.__pass(110); return window.__veyr.villagers(); });
    check(v.every((q) => q.day === "out"), "everybody back at work in the morning " + v.map((q) => `${q.id}:${q.x.toFixed(1)},${q.z.toFixed(1)}:${q.clip}`).join(" "));
  }
}
