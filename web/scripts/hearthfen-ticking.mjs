// Listens to Hearthfen in the real game. The village forge used to strike a synthesised hammer by itself about every
// 0.65 s (removed 21 Dec 2026). This logs every synthesised note the page starts, on the title screen, on the walk in,
// beside the forge by day and night, and near the castle, and checks that no note repeats like a clock there while the
// ambience, the music box, a swung weapon and the music still sound.
//   npm run build && npx vite preview --port 4173 --strictPort &   node scripts/hearthfen-ticking.mjs [--url URL] [--out folder]
//   --out also saves a recording of the game's own output and a screenshot for each place. --report only prints.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out");
const report = process.argv.includes("--report");
const SECS = 12;
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 960, height: 540, quality: arg("quality", "low") });
const { page, V } = h;
await page.addInitScript(() => {
  localStorage.setItem("veyrmarch.muted", "0");
  // the ambience on its own first; the music is switched on and checked at the end
  localStorage.setItem("veyrmarch.muted.music", sessionStorage.getItem("withMusic") ? "0" : "1");
  // recorded sounds are known by the file they came from
  const file = new WeakMap();
  const bytes = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () { const b = await bytes.call(this); file.set(b, this.url.split("/").pop().split(".")[0]); return b; };
  const decode = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (b, ...a) { const name = file.get(b); const buf = await decode.call(this, b, ...a); file.set(buf, name); return buf; };
  const beds = [];
  /** the looping beds that can be heard now, with their level */
  window.__beds = () => Object.fromEntries(beds.map((n) => [file.get(n.buffer), [...down.get(n)][0].gain.value]).filter(([k, v]) => k && v > 0.005).map(([k, v]) => [k, +v.toFixed(3)]));
  const notes = (window.__notes = []);
  const down = new WeakMap();
  /** true when everything after this node passes a level turned to zero (the muted music) */
  const silent = (n, depth = 0) => {
    const next = [...(down.get(n) ?? [])];
    return next.length > 0 && depth < 8 && next.every((m) => (m instanceof GainNode && m.gain.value === 0) || silent(m, depth + 1));
  };
  const firstValue = new WeakMap();
  const setAt = AudioParam.prototype.setValueAtTime;
  AudioParam.prototype.setValueAtTime = function (v, t) { if (!firstValue.has(this)) firstValue.set(this, v); return setAt.call(this, v, t); };
  const oscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (t = 0) { notes.push({ t: t || this.context.currentTime, f: firstValue.get(this.frequency) ?? this.frequency.value, silent: silent(this) }); return oscStart.call(this, t); };
  const bufStart = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (t = 0, ...a) { if (this.loop) beds.push(this); else notes.push({ t: t || this.context.currentTime, take: file.get(this.buffer) ?? "noise", silent: silent(this) }); return bufStart.call(this, t, ...a); };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...a) {
    if (to instanceof AudioDestinationNode) {
      const tap = (window.__tap ??= this.context.createMediaStreamDestination());
      window.__ctx = this.context;
      connect.call(this, tap);
    }
    if (to instanceof AudioNode) down.set(this, (down.get(this) ?? new Set()).add(to));
    return connect.call(this, to, ...a);
  };
  const hold = () => { if (window.__hour !== undefined) window.__veyr?.setHour(window.__hour); requestAnimationFrame(hold); };
  hold();
});

/**
 * What an ear calls ticking: one pitch (within 6%), or a burst of noise, struck evenly at least six times in the
 * window and no more than two seconds apart. The old hammer came every 0.65 s, stretched to about a second here because
 * a software-rendered game draws few frames. Oscillators under 20 Hz only wobble other sounds and are not heard.
 */
function clocks(notes) {
  const even = (list) => {
    const ts = list.map((n) => n.t).sort((a, b) => a - b);
    const gaps = ts.slice(1).map((t, k) => t - ts[k]);
    const mean = gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1);
    const dev = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / (gaps.length || 1));
    return ts.length >= 6 && mean <= 2 && dev < mean * 0.5 ? { times: ts.length, every: +mean.toFixed(2) } : null;
  };
  const heard = notes.filter((n) => !n.silent);
  const osc = heard.filter((n) => n.f >= 20).sort((a, b) => a.f - b.f);
  const found = [];
  for (let i = 0; i < osc.length; ) {
    let j = i;
    while (j < osc.length && osc[j].f <= osc[i].f * 1.06) j++;
    const e = even(osc.slice(i, j));
    if (e) found.push({ hz: Math.round(osc[i].f), ...e });
    i = j;
  }
  const e = even(heard.filter((n) => n.take === "noise"));
  if (e) found.push({ noise: true, ...e });
  return found;
}

const results = {};
async function listen(name, during) {
  const from = await page.evaluate((rec) => {
    window.__notes.length = 0;
    if (rec) {
      const r = (window.__rec = new MediaRecorder(window.__tap.stream, { audioBitsPerSecond: 128000 }));
      window.__chunks = [];
      r.ondataavailable = (e) => window.__chunks.push(e.data);
      r.start();
    }
    return window.__ctx.currentTime;
  }, !!out);
  if (during) await during();
  await page.waitForFunction((t) => window.__ctx.currentTime >= t, from + SECS);
  const notes = await page.evaluate(() => window.__notes.slice());
  if (out) {
    const b64 = await page.evaluate(() => new Promise((ok) => {
      window.__rec.onstop = () => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.readAsDataURL(new Blob(window.__chunks)); };
      window.__rec.stop();
    }));
    writeFileSync(join(out, name + ".webm"), Buffer.from(b64, "base64"));
    await page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
  }
  const beds = await page.evaluate(() => window.__beds());
  const takes = {};
  for (const n of notes) if (n.take && !n.silent) takes[n.take] = (takes[n.take] ?? 0) + 1;
  results[name] = { notes, takes, beds, clocks: clocks(notes) };
  console.log(`${name}: ${notes.filter((n) => n.f >= 20 && !n.silent).length} notes heard, ticking: ${JSON.stringify(results[name].clocks)}\n    takes ${JSON.stringify(takes)}\n    beds ${JSON.stringify(beds)}`);
}
const place = async (x, z, yaw, hour) => {
  await page.evaluate((v) => { window.__hour = v; }, hour);
  await V("teleport", x, z, "over");
  await V("face", yaw, 0.12);
  await h.settle(6);
};

try {
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.waitForSelector(".vm-title");
  await page.mouse.click(4, 300); // sound starts with the first touch
  await page.waitForFunction(() => window.__ctx?.state === "running");
  await listen("0-title");
  // one screen at a time: each is waited for before its button is pressed
  await h.click("^Single Player");
  await page.waitForSelector(".vm-select");
  await h.click("^New Character$");
  await page.waitForSelector(".vm-creator:not(.vm-select) input");
  await page.fill(".vm-creator:not(.vm-select) input", "Listener");
  await h.click("^(Create|Wake in Hearthfen)$");
  for (let i = 0; i < 80 && (await V("state")).mode !== "play"; i++) {
    (await h.click("^Play$")) || (await h.click("^New World$")) || (await h.click("^Create$"));
    await page.waitForTimeout(1500);
  }
  assert.equal((await V("state")).mode, "play");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__ctx?.state === "running");
  await V("god", true);
  await V("setWeather", "clear");
  await place(1, 34, Math.PI, 12);
  await listen("1-approach", async () => { // through the north gate, toward the forge
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(7000);
    await page.keyboard.up("KeyW");
  });
  await place(8, 3, Math.atan2(3, 4), 12);
  await listen("2-forge-day");
  await place(8, 3, Math.atan2(3, 4), 23);
  await listen("3-forge-night");
  await listen("4-swing", async () => { for (let i = 0; i < 3; i++) { await V("swing", false); await page.waitForTimeout(1500); } });
  await place(4, 158, 0, 12);
  await listen("5-castle-box");
  const samples = await V("sfx");
  console.log("recordings", JSON.stringify(samples));
  await page.evaluate(() => sessionStorage.setItem("withMusic", "1"));
  await page.reload();
  await page.waitForSelector(".vm-title");
  await page.mouse.click(4, 300);
  await page.waitForFunction(() => window.__ctx?.state === "running" && window.__veyr);
  await listen("6-title-music");
  const music = await V("music");
  console.log("music", JSON.stringify(music));
  if (!report) {
    for (const n of ["0-title", "1-approach", "2-forge-day", "3-forge-night", "4-swing"]) assert.deepEqual(results[n].clocks, [], `${n}: nothing ticks`);
    const heard = (n, re) => Object.keys(results[n].takes).some((k) => re.test(k));
    assert.ok(heard("4-swing", /^swing/), "a swung weapon is heard");
    assert.ok(heard("1-approach", /^step/), "footsteps are heard");
    assert.ok(results["2-forge-day"].beds.amb_wind && results["2-forge-day"].beds.amb_forest, "wind and birds by day");
    assert.ok(results["3-forge-night"].beds.amb_night, "crickets by night");
    // the box plays through the music level, so its notes are counted whether or not that is up
    assert.ok(results["5-castle-box"].notes.filter((n) => n.f).length > 10, "Cookie's music box plays");
    assert.deepEqual(samples.failed, [], "every recording loads");
    assert.ok(music, "the soundtrack runs");
    assert.deepEqual(h.errors, [], "no page errors");
    console.log("PASS");
  }
} finally {
  await h.browser.close();
}
