// Headless only. Use a transient silent fixture, never a paid clip or player recording.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const [catalogue, village] = process.argv.slice(2);
const info = JSON.parse(readFileSync(catalogue));
const line = JSON.parse(readFileSync(village))[0];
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
} finally {
  await browser.close();
}
