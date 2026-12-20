import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "weapon-combat-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 900, height: 520, quality: "low" });
const { page } = h;
const requested = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (path.startsWith("/audio/sfx/wc_")) requested.push(path);
});
const families = {
  sword: ["blade", "blade"], greatsword: ["weight", "blade"], axe: ["weight", "axe"],
  mace: ["weight", "blunt"], dagger: ["quick", "thrust"], spear: ["quick", "thrust"],
  staff: ["blade", "blunt"], fists: ["quick", "fist"], pick: ["weight", "thrust"],
};
const beats = Object.entries(families).flatMap(([weapon, [swing, hit]]) => [
  [{ weapon, type: "swing" }, `wc_sw_${swing}`],
  [{ weapon, type: "hit" }, `wc_hit_${hit}`],
]).concat([
  [{ weapon: "shield", type: "block", surface: "shield" }, "wc_hit_wood"],
  [{ weapon: "axe", type: "crit", surface: "bone", heavy: true }, "wc_hit_bone"],
  [{ weapon: "sword", type: "block", surface: "metal" }, "wc_hit_metal"],
]);
const ids = [...new Set(beats.map(([, id]) => id))];
const dispatch = (events, options = {}) => page.evaluate(({ events, options }) => {
  const { audio, trace } = window.weaponCheck;
  trace.length = 0;
  const { x, y, z } = audio.listener.pos;
  for (const event of events) audio.weaponHit({
    ...event, at: { pos: { x: x + (options.far ? 10000 : 3), y, z }, eventId: options.eventId },
  });
  return trace.slice();
}, { events, options });

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requested, []);
  console.log("ok   title audio unlock fetched no weapon variation pools");
  await h.enter("Weapon Audio Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const property = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", { ...property, get() {
      window.weaponCheck = { audio: this, trace: [], fallback: 0 };
      return property.get.call(this);
    } });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", property);
    const capture = window.weaponCheck;
    const { audio } = capture;
    const swing = audio.swing;
    audio.swing = function (...args) {
      if (this.scope) capture.fallback++;
      return swing.apply(this, args);
    };
    const play = audio.spatial.play;
    audio.spatial.play = function (buffer, pos, options) {
      if (options.key.startsWith("wc_")) capture.trace.push({
        id: options.key,
        take: audio.samples.bufs.get(options.key).indexOf(buffer),
        rate: options.playbackRate,
        gain: options.volume,
        positional: !!audio.scope && pos.x === audio.listener.pos.x + 3,
      });
      return play.call(this, buffer, pos, options);
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.weaponCheck.audio.ctx.state === "running" && window.weaponCheck.audio.scene.mode === "play");
  const sword = beats[0][0];
  assert.deepEqual(await dispatch([sword], { far: true }), []);
  assert.deepEqual(requested, []);
  assert.deepEqual(await dispatch([sword, sword], { eventId: "first-sword" }), []);
  assert.equal(await page.evaluate(() => window.weaponCheck.fallback), 1);
  console.log("ok   far event is culled; first near swing uses existing fallback once");

  await dispatch(beats.map(([event]) => event));
  await page.waitForFunction((ids) => ids.every((id) => window.weaponCheck.audio.samples.bufs.get(id)?.length === 2), ids);
  const trace = await dispatch(beats.map(([event]) => event));
  assert.deepEqual(trace.map(({ id, positional }) => [id, positional]), beats.map(([, id]) => [id, true]));
  assert.ok(trace[8].rate > trace[10].rate, "dagger swing is quicker than spear");
  console.log(`ok   recorded swings/impacts for ${Object.keys(families).join(", ")}; wood/shield, metal and bone contacts`);

  const takes = await dispatch(Array.from({ length: 8 }, () => sword));
  assert.equal(takes.length, 8);
  assert.ok(takes.every(({ take }, i) => take >= 0 && (!i || take !== takes[i - 1].take)));
  assert.ok(new Set(takes.map(({ rate }) => rate)).size > 1);
  assert.ok(new Set(takes.filter(({ take }) => take === takes[0].take).map(({ gain }) => gain)).size > 1);
  assert.equal((await dispatch([sword, sword], { eventId: "decoded-sword" })).length, 1);
  console.log("ok   repeated recordings alternate takes, vary pitch and gain, and dedupe by event ID");
  assert.deepEqual(requested.sort(), ids.flatMap((id) => [1, 2].map((i) => `/audio/sfx/${id}_${i}.opus`)).sort());
  console.log("ok   all 22 Opus weapon takes fetched exactly once");

  await h.V("renderMin", 8);
  await page.evaluate((rows) => {
    const caption = document.createElement("pre");
    caption.textContent = ["Weapon audio bus — decoded Opus", ...rows].join("\n");
    caption.style.cssText = "position:absolute;z-index:10000;top:3em;left:1em;background:#172021;color:#fff;padding:0.8em;margin:0;font:13px monospace";
    document.body.appendChild(caption);
  }, [...Object.entries(families).map(([weapon, [sw, hit]]) => `${weapon}: ${sw} swing / ${hit} impact`), "shield / metal / bone contacts; no immediate repeats"]);
  await page.screenshot({ path: join(out, "weapon-combat-audio-bus.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
