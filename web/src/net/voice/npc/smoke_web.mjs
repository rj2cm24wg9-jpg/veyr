// Headless only. Use a transient silent fixture, never a paid clip or player recording.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const [catalogue, village] = process.argv.slice(2);
const info = JSON.parse(readFileSync(catalogue));
const rows = JSON.parse(readFileSync(village));
const line = rows[0];
const captions = execFileSync("python3", ["-c", `
import sys, json
from package_web import host
info=json.load(open(sys.argv[1]))
for row in info["lines"].values():
    row["audio"] = None
sys.stdout.buffer.write(host(info))
`, catalogue], { encoding: "utf8" });
const audio = execFileSync("ffmpeg", ["-v","error","-f","lavfi","-i","anullsrc=r=44100:cl=mono",
  "-t","1.5","-b:a","128k","-f","mp3","pipe:1"]);
const host = execFileSync("python3", ["-c", `
import sys, json
from package_web import host, digest
info=json.load(open(sys.argv[1]))
row=info["lines"][sys.argv[2]]
row["audio"]=dict(path="npc-voice/"+row["clip"]+".mp3", **digest(sys.stdin.buffer.read()))
sys.stdout.buffer.write(host(info))
`, catalogue, line.id], { input: audio, encoding: "utf8" });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args: ["--autoplay-policy=no-user-gesture-required"] });
try {
  const page = await browser.newPage();
  let mode, requests = 0;
  await page.route("**/*", route => {
    if (route.request().resourceType() === "document")
      return route.fulfill({ contentType: "text/html", body:
        `<script data-release="${info.release}" data-version="${info.version}"></script>` });
    assert.ok(route.request().url().endsWith("/npc-voice/" + line.clip + ".mp3"));
    requests++;
    const body = Buffer.from(audio);
    if (mode === "stale") body[0] ^= 1;
    return route.fulfill({ status: mode === "missing" ? 404 : 200, contentType: "audio/mpeg", body });
  });
  await page.goto("https://local.invalid/r" + info.release + "/index.html");
  await page.addScriptTag({ content: host });
  await page.evaluate(row => {
    window.client = window.VeyrNPC.create(JSON.stringify([row]));
    const source = { x: 0, y: 0, z: 0, zone: "hearthfen" };
    client.open(JSON.stringify({ npc: row.npc, source, listener: { ...source, x: 1, rightX: 1, rightZ: 0 },
      choices: { repeat: { id: row.id, questState: row.questState } } }));
  }, line);
  assert.equal(requests, 0);
  for (mode of ["good", "missing", "stale"]) {
    const caption = await page.evaluate(() => {
      client.choose("repeat");
      return JSON.parse(client.poll()).caption;
    });
    assert.equal(caption, line.name + " — " + line.subtitle);
    await page.waitForFunction(state => JSON.parse(client.poll()).audio === state,
      mode === "good" ? "playing" : "caption-only", { timeout: 5000 });
    console.log(mode, "caption-first and expected Web Audio state");
  }
  assert.equal(requests, 3);
  await page.evaluate(() => {
    client.dispose();
    window.__veyrXbox = Object.freeze({ bridge: 1 });
    window.VeyrVoice = Object.freeze({ owner: "room" });
    window.devices = [];
    for (const key of ["AudioContext", "SpeechRecognition", "webkitSpeechRecognition"]) {
      window[key] = class { constructor() { devices.push(key); throw Error(key); } };
    }
    // Even a release with an available voice clip cannot opt into input on Xbox.
  });
  await page.evaluate(l => {
    const c = window.VeyrNPC.create(JSON.stringify([l]));
    c.open(JSON.stringify({ npc: l.npc, listener: {}, source: {}, choices: {} }));
    c.optIn(true);
    c.down();
    c.up();
    c.dispose();
  }, line);
  await page.addScriptTag({ content: captions });
  const result = await page.evaluate(rows => {
    const c = window.VeyrNPC.create(JSON.stringify(rows));
    const source = { x: 0, y: 0, z: 0, zone: "hearthfen" };
    const listener = { ...source, x: 1, rightX: 1, rightZ: 0 };
    const states = rows.map(row => {
      c.open(JSON.stringify({ npc: row.npc, source, listener,
        choices: { repeat: { id: row.id, questState: row.questState } } }));
      c.optIn(true);
      c.down();
      c.up();
      c.choose("repeat");
      return JSON.parse(c.poll());
    });
    window.dispatchEvent(new Event("blur"));
    c.choose("repeat");
    const cleared = JSON.parse(c.poll());
    c.dispose();
    return { states, cleared, devices, room: window.VeyrVoice.owner };
  }, rows);
  assert.deepEqual(result.states, rows.map(row => ({
    caption: row.name + " — " + row.subtitle, audio: "caption-only", mic: "off",
  })));
  assert.equal(result.cleared.caption, "");
  assert.equal(result.room, "room");
  assert.deepEqual(result.devices, []);
  assert.equal(requests, 3);
  console.log(rows.length, "Xbox captions without audio contexts, requests or recognition");
} finally {
  await browser.close();
}
