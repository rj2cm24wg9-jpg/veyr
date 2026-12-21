import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

test("idle Hearthfen has no repeating forge tones or clicks, while beds, music and bell remain active", async t => {
  const vite = await createServer({
    root: fileURLToPath(new URL("../", import.meta.url)),
    configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  t.after(() => vite.close());
  const { Audio } = await vite.ssrLoadModule("/src/game/engine/audio.ts");
  const audio = new Audio();
  const gain = () => ({ gain: { setTargetAtTime(value) { this.value = value; } } });
  for (const key of ["windGain", "leafGain", "moanGain", "rainGain", "waterGain", "boxGain", "wet", "amb"])
    audio[key] = gain();
  audio.bed = Object.fromEntries(["wind", "crypt", "rain", "forest", "night", "water"].map(k => [k, gain()]));
  audio.samples = { looping: () => true };
  audio.ctx = { currentTime: 0 };
  const tones = [], clicks = [], themes = [];
  audio.tone = hz => tones.push(hz);
  audio.hiss = () => clicks.push(audio.ctx.currentTime);
  audio.music = { tick: theme => themes.push(theme) };

  // Replay the former forge-centre and title inputs, long enough for multiple timer periods.
  for (const forge of [1, 0.4]) {
    for (let frame = 0; frame < 180; frame++) {
      audio.ctx.currentTime += 1 / 60;
      audio.tick({ theme: "hearthfen", day: 1, forest: 0.6, water: 0.5, indoor: false,
        forge, intensity: 0, box: 0, boxRate: 1 });
    }
    assert.deepEqual(clicks, []);
    assert.deepEqual(tones, []);
    for (const bed of ["forest", "wind", "water"]) assert.ok(audio.bed[bed].gain.value > 0, bed);
  }
  assert.deepEqual(themes, Array(360).fill("hearthfen"));
  audio.bell(0.3, 330);
  assert.deepEqual(tones, [330, 330 * 2.76, 330 * 5.4, 165]);
});
