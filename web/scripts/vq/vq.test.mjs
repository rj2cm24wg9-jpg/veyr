// node --test scripts/vq/vq.test.mjs   (the image tests need Playwright's Chromium and skip without it)
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { difference, imagePage, luminance, shotsOf, validate } from "./lib.mjs";

const doc = JSON.parse(readFileSync(new URL("./vq-scenes.json", import.meta.url), "utf8"));
const copy = () => structuredClone(doc);

test("the scene list is the 34 fixed scenes: 27 regional, 4 bosses, 3 characters", () => {
  assert.deepEqual(validate(doc), []);
  assert.equal(doc.scenes.filter((s) => s.set !== "extra").length, 34);
  assert.equal(new Set(doc.scenes.flatMap(shotsOf).map((s) => s.name)).size, doc.scenes.flatMap(shotsOf).length);
});

test("validate rejects a broken list", () => {
  let d = copy(); d.scenes.splice(d.scenes.findIndex((s) => s.set === "regional"), 1);
  assert.ok(validate(d).some((p) => p.includes("expected 27")));
  d = copy(); d.scenes[1].id = d.scenes[0].id;
  assert.ok(validate(d).some((p) => p.startsWith("duplicate id")));
  d = copy(); delete d.scenes[0].seed;
  assert.ok(validate(d).some((p) => p.includes("missing seed")));
  d = copy(); d.scenes.push(d.scenes.shift());
  assert.ok(validate(d).includes("boss scenes must come last"));
  d = copy(); d.scenes[0].x = 9999;
  assert.ok(validate(d, { [d.scenes[0].zone]: { bounds: { minX: -100, maxX: 100, minZ: -100, maxZ: 100 } } }).some((p) => p.includes("is outside")));
});

test("dist is accepted for player and npc scenes", () => {
  const d = copy();
  d.scenes.find((s) => s.kind === "player").dist = 2.4;
  d.scenes.find((s) => s.kind === "npc").dist = 3.2;
  assert.deepEqual(validate(d), []);
});

test("dist is restricted to player and npc scenes and the 1.2–12 m range", () => {
  let d = copy();
  d.scenes.find((s) => s.kind === "view").dist = 2.4;
  assert.ok(validate(d).some((p) => p.includes("dist only allowed")));
  for (const dist of [1.0, 13]) {
    d = copy();
    d.scenes.find((s) => s.kind === "player").dist = dist;
    assert.ok(validate(d).some((p) => p.includes("dist out of range")));
  }
});

test("validate rejects a bad closeClip", () => {
  const d = copy();
  d.scenes.find((s) => s.kind === "player").closeClip = [0.8, 0, 0.4, 0.5];
  assert.ok(validate(d).some((p) => p.includes("bad closeClip")));
});

for (const extra of [[], ["--out"]]) test("--baseline with an alternate scenes file requires --out DIR " + extra.join(" "), () => {
  const dir = mkdtempSync(join(tmpdir(), "vq-scenes-file-"));
  const scenesFile = join(dir, "vq-scenes.json");
  const d = copy();
  d.scenes = d.scenes.filter((s) => s.set !== "extra");
  writeFileSync(scenesFile, JSON.stringify(d));
  const result = spawnSync(process.execPath, [fileURLToPath(new URL("./vq.mjs", import.meta.url)), "capture", "--baseline", "--scenes-file", scenesFile, ...extra], {
    cwd: process.cwd(),
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /--baseline with --scenes-file needs --out DIR: the stored baseline is the standard vq-scenes\.json set/);
  assert.doesNotMatch(result.stdout, /HEADLESS/);
});

test("difference and luminance measure images", async (t) => {
  let ip;
  try { ip = await imagePage(); } catch { return t.skip("no Chromium"); }
  try {
    const dir = mkdtempSync(join(tmpdir(), "vq-"));
    const make = async (name, left, right) => {
      const b64 = await ip.page.evaluate(([l, r]) => {
        const c = document.createElement("canvas"); c.width = 40; c.height = 20;
        const g = c.getContext("2d"); g.fillStyle = l; g.fillRect(0, 0, 20, 20); g.fillStyle = r; g.fillRect(20, 0, 20, 20);
        return c.toDataURL("image/png").split(",")[1];
      }, [left, right]);
      writeFileSync(join(dir, name), Buffer.from(b64, "base64"));
      return join(dir, name);
    };
    const black = await make("a.png", "#000", "#000");
    const half = await make("b.png", "#000", "#fff");
    assert.equal(await luminance(ip.page, black), 0);
    assert.equal(await luminance(ip.page, half), 127.5);
    assert.deepEqual(await difference(ip.page, black, black), { sameSize: true, meanAbsDiff: 0, changedPct: 0, lumBefore: 0, lumAfter: 0 });
    assert.deepEqual(await difference(ip.page, black, half), { sameSize: true, meanAbsDiff: 127.5, changedPct: 50, lumBefore: 0, lumAfter: 127.5 });
  } finally { await ip.close(); }
});
