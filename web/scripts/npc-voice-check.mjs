// The people speak in the real game: the talk box, passers-by, the road, a shopkeeper's notice and a boss, and
// silence when muted. Plays the recordings through the browser's own audio and lists any that would not load.
//   node scripts/npc-voice-check.mjs --url http://127.0.0.1:4173/ --out /tmp/voice [--phone 1]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/voice"), phone = !!arg("phone", "");
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: phone ? 844 : 1280, height: phone ? 390 : 720, touch: phone, quality: "low", query: "?bench=1" });
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
const log = () => h.V("voiceLog");
const wait = (ms) => h.page.waitForTimeout(ms);
async function until(fn, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(100)) if (await fn()) return true;
  return false;
}
const bad = [];
h.page.on("response", (r) => { if (r.url().includes("/audio/voice/") && !/^audio/.test(r.headers()["content-type"] ?? "")) bad.push(r.url()); });
try {
  await h.enter("Listener");
  await h.V("god", true);
  await h.V("mute", false); // the harness starts muted
  // the first press is what lets a browser make sound
  await h.page.keyboard.press("Shift");
  await h.settle(4);
  const shut = async () => { for (let i = 0; i < 20 && (await h.V("talkView")); i++) { const v = await h.V("talkView"); if (v.choices.length) await h.V("choose", v.choices.at(-1).i); else await h.V("talkNext"); await h.settle(1); } };
  for (const who of ["tanic", "mara", "penn", "bramble", "sera", "corrin", "child1", "v1"]) {
    const before = (await log()).played.length;
    if (!(await h.V("talkNpc", who))) { check(false, who + " is in Hearthfen"); continue; }
    check(await until(async () => (await log()).played.length > before), `${who} speaks: ${(await h.V("talkView"))?.text}`);
    if (who === "mara") {
      await wait(1500);
      await h.page.screenshot({ path: `${out}/talk${phone ? "-phone" : ""}.png` });
    }
    await shut();
  }
  // Hearthfen by day: someone calls out as you stand on the green
  let n = (await log()).played.length;
  const called = await until(async () => (await log()).played.length > n, 45000);
  check(called, "a passer-by is heard");
  if (called) await h.page.screenshot({ path: `${out}/hail${phone ? "-phone" : ""}.png` });
  n = (await log()).played.length;
  await h.V("speak", "Kneel. Everyone does, in the end.");
  check(await until(async () => (await log()).played.length > n), "a boss line plays its recording");
  // muted: nothing is asked for
  const asked = [];
  h.page.on("request", (r) => { if (r.url().includes("/audio/voice/")) asked.push(r.url()); });
  await h.V("mute", true);
  await h.settle(2);
  await h.V("talkNpc", "wenna") || await h.V("talkNpc", "v2");
  await wait(1200);
  check(!!(await h.V("talkView")) && asked.length === 0, "muted: the words are there and nothing is fetched");
  const end = await log();
  check(end.missing.length === 0 && bad.length === 0, `every recording loaded (${end.played.length} played, missing ${JSON.stringify(end.missing)} ${bad.join(" ")})`);
} finally {
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
