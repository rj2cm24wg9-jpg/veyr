// Run against a local Web release with the real shell bridge, never live saves.
const { chromium } = require(process.env.PLAYWRIGHT || "../web/node_modules/playwright");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const { mkdirSync, copyFileSync, readFileSync, writeFileSync, unlinkSync, rmdirSync } = require("node:fs");
const { createHash } = require("node:crypto");
const bridge = execFileSync("git", ["show", "9b063c02008fe600cc5b3b8997d523257a731d4f:xbox/Veyrmarch/Bridge/bridge.js"], { encoding: "utf8" });

const updateTest = process.env.UPDATE_TEST === "1";
const previous = process.env.PREVIOUS_RELEASE;
const handoff = previous || updateTest || process.env.HANDOFF === "1";
const xbox = handoff || process.env.XBOX === "1";
const packaged = xbox || process.env.PACKAGED === "1";
async function main() {
  const staged = [];
  let fixture;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 768, height: 432 } });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => {
      if (m.type() === "error" || /SCRIPT ERROR/.test(m.text())) errors.push(m.text());
    });
    const clips = [];
    await page.route("**/npc-voice/*.mp3", route => {
      clips.push(route.request().url().split("/").pop());
      return route.fulfill({ status: 200, body: "" }); // exercise caption fallback
    });
    // With PACKAGED=1 only the shipped npc.js can install the bridge.
    const host = packaged ? "" : require("node:fs").readFileSync(process.env.NPC_HOST, "utf8")
      + "\nwindow.VeyrNPC = VeyrNPC;";
    // Use the same Windows button mapping as a virtual desktop pad for the
    // opt-in speech tests. Only the console test installs WebView2 on the page.
    const input = xbox ? "window.chrome.webview = fakePort;\n" + bridge.replace("%SHELL%", "0.1.6.0").replace("%MODEL%", "Xbox Series X") : `
      const padWindow = {
        chrome: {webview: fakePort},
        addEventListener: window.addEventListener.bind(window),
        dispatchEvent: window.dispatchEvent.bind(window)
      };
      padWindow.top = padWindow;
      ((window) => { ${bridge} })(padWindow);
    `;
    await page.addInitScript({ content: host + `
      window.turns = [];
      window.SpeechRecognition = class {
        processLocally = false;
        start() {
          window.turns.push(this.processLocally && this.lang === "en-GB" ? "local" : "unexpected");
          window.recognizer = this;
        }
        stop() {
          window.turns.push("end");
          if (window.words) this.onresult({results: [{isFinal: true, 0: {transcript: window.words}}]});
          this.onend();
        }
        abort() {}
      };
      const fakePort = {
        addEventListener: (name, callback) => window.feed = callback,
        postMessage: message => { if (message.t === "ready") window.ready = message.v; }
      };
    ` + input });
    const sample = (b, on = true) => page.evaluate(([b, on]) =>
      window.feed({ data: { t: "pad", v: 1, i: 0, on, b, l: 0, r: 0, lx: 0, ly: 0, rx: 0, ry: 0 } }), [b, on]);
    const frames = () => page.evaluate(() => new Promise(resolve => {
      let left = 4;
      const frame = () => --left ? requestAnimationFrame(frame) : resolve();
      requestAnimationFrame(frame);
    }));
    const expect = async text => {
      console.log("Waiting for", text, await page.locator("#canvas").getAttribute("aria-label"), errors);
      await page.waitForFunction(text => document.querySelector("#canvas")?.getAttribute("aria-label")?.includes(text),
        text, { timeout: 60000 });
      console.log("Verified", text);
    };
    const tap = async (button, expected) => {
      await sample(button);
      await frames();
      await sample(0);
      await frames();
      await expect(expected);
    };
    const shot = async name => {
      if (process.env.SHOTS) {
        mkdirSync(process.env.SHOTS, { recursive: true });
        await page.screenshot({ path: process.env.SHOTS + "/" + name + ".png" });
      }
    };
    const start = async () => {
      await expect("Enter the quarry • Low");
      assert.equal(await page.evaluate(() => window.ready), 1);
      await sample(0);
      await frames();
    };
    if (packaged) {
      const url = "http://127.0.0.1:8181/" + (handoff ? "handoff" : "packaged") + "/index.html";
      if (previous) {
        // Unpack both actual archives under build/handoff, newest last.
        const next = require("./release/content-manifest.json");
        assert.match(previous, /^[0-9]{10}$/);
        assert.ok(Number(previous) < next.release);
        const oldURL = new URL("r" + previous + "/index.html", url).href;
        await page.goto(oldURL);
        await start();
        await expect("Update " + next.version + " available");
        await tap(4, "Third person • Stone 0");
        await tap(4, "Third person • Stone 1");
        assert.equal(page.url(), oldURL);
        await tap(1, "Paused");
        await tap(2, "Enter the quarry • Low");
        await expect("Update " + next.version + " available");
        await tap(1, "Diagnostics •");
        await shot("before-update");
        await Promise.all([page.waitForURL(new URL(next.entry, url).href, {timeout: 60000}), sample(16)]);
        await start();
        await expect("Hearthfen " + next.version);
        await expect("Content up to date");
        await tap(4, "Third person • Stone 1");
        await shot("after-update");
        assert.deepEqual(errors, []);
        assert.deepEqual(clips, []);
        return;
      }
      if (updateTest) {
        // Simulate a new directory with the identical game payload, on this origin
        // only. No new version is published or written into the release.
        const old = require("./release/content-manifest.json");
        // AudioWorklet requests bypass page.route in Chromium. Serve a real
        // second directory beside the unpacked test fixture, including worklets.
        const release = Date.now();
        const from = "r" + old.release + "/", to = "r" + release + "/";
        const next = JSON.parse(JSON.stringify(old).replaceAll(from, to));
        next.release = release;
        const base = __dirname + "/build/handoff/";
        mkdirSync(base + to); // exclusive, never touch a pre-existing directory
        fixture = base + to;
        for (const file of Object.keys(old.files).filter(path => path.startsWith(from))) {
          const dest = file.replace(from, to);
          if (file === old.entry) {
            const html = readFileSync(base + file, "utf8").replace(
              'data-release="' + old.release + '"', 'data-release="' + next.release + '"');
            next.files[dest] = { bytes: Buffer.byteLength(html), sha256: createHash("sha256").update(html).digest("hex") };
            writeFileSync(base + dest, html);
          } else copyFileSync(base + file, base + dest);
          staged.push(base + dest);
        }
        const newURL = new URL(next.entry, url).href;
        let checks = 0;
        await page.route("**/handoff/content-manifest.json", r => {
          checks++;
          return r.fulfill({ json: checks === 1 ? {} : next });
        });
        await page.goto(url);
        await page.waitForURL("**/" + old.entry);
        await start();
        await expect("Update check unavailable");
        await tap(4, "Third person • Stone 0");
        await tap(4, "Third person • Stone 1");
        assert.equal(checks, 1);
        assert.equal(await page.evaluate(() => window.VeyrContent.available()), false);
        await tap(1, "Paused");
        await tap(2, "Enter the quarry • Low");
        await expect("Update " + next.version + " available");
        await tap(1, "Diagnostics •");
        await shot("update");
        assert.equal(page.url(), new URL(old.entry, url).href);
        const launcher = url + "?release=" + next.release;
        await page.route(launcher, r => r.fulfill({
          contentType: "text/html",
          body: '<meta http-equiv="refresh" content="0;url=./' + next.entry + '">',
        }));
        await Promise.all([page.waitForURL(newURL, { timeout: 60000 }), sample(16)]);
        await start();
        await expect("Content up to date");
        await tap(4, "Third person • Stone 1");
        await shot("updated-save");
        assert.deepEqual(errors, []);
        assert.equal(checks, 3);
        return;
      }
      await page.goto(url);
      if (handoff) await page.waitForURL("**/" + require("./release/content-manifest.json").entry);
      await start();
      assert.equal(await page.evaluate(() => typeof window.VeyrNPC?.create), "function");
      const [first, next] = require("./village_lines.json").map(row => row.subtitle);
      if (handoff) {
        const info = require("./release/content-manifest.json");
        await expect("Hearthfen " + info.version);
        await expect("0.1.6.0");
        await expect("Content up to date");
        await shot("title");
        await tap(1, "Diagnostics • Software renderer detected");
        await shot("diagnostics");
        await tap(4, "Enter the quarry • Low");
        assert.equal(await page.evaluate(() => crossOriginIsolated), false);
        assert.equal(await page.evaluate(() => window.VeyrContent.available()), false);
      }
      await tap(4, "Third person • Stone 0");
      if (xbox) {
        assert.equal(await page.evaluate(() => window.__veyrXbox.bridge), 1);
        await tap(16, first);
        await expect("Controller only • Mic off");
        await shot("xbox-third");
        await tap(32, first);
        await tap(32, first);
        await tap(4, next);
        await tap(256, next);
        await tap(8, "Third person • Stone 0");
        await tap(8192, "First person • Stone 0");
        await tap(16, first);
        await tap(512, next);
        await shot("xbox-first");
        await sample(0, false);
        await expect("Controller disconnected");
        await sample(0);
        await frames();
        await tap(1, "First person • Stone 0");
        await tap(4, "First person • Stone 1");
        await shot("xbox-stone");
        if (handoff) {
          await tap(16, first);
          await page.evaluate(() => {
            window.feed({ data: { t: "suspend" } });
            window.feed({ data: { t: "suspend" } });
          });
          await expect("Paused • Suspended");
          await sample(0);
          await frames();
          await tap(4, "Paused • Suspended");
          await shot("suspended");
          await tap(1, "First person • Stone 1");
          await tap(1, "Paused");
          await tap(2, "Enter the quarry • Low");
          await expect("Content up to date");
          await page.goto(url);
          await page.waitForURL("**/" + require("./release/content-manifest.json").entry);
          await start();
          await tap(4, "Third person • Stone 1");
          await shot("reloaded");
        }
        assert.deepEqual(await page.evaluate(() => window.turns), []);
        assert.deepEqual(clips, []);
        assert.deepEqual(errors, []);
        return;
      }
      await tap(4, first);
      await tap(32, "Mic enabled");
      assert.deepEqual(await page.evaluate(() => window.turns), []);
      for (const words of ["hello", "repeat"]) {
        await page.evaluate(s => window.words = s, words);
        await sample(32);
        await expect("Listening");
        await sample(0);
        await expect("Mic enabled");
        await expect(next);
        await shot(words);
      }
      assert.deepEqual(await page.evaluate(() => window.turns), ["local", "end", "local", "end"]);
      await tap(256, next);
      await tap(512, first);
      await tap(32, "Mic enabled");
      await sample(32);
      await expect("Listening");
      await sample(0, false);
      await expect("Controller disconnected");
      // A recognizer can deliver a late result after focus or pad loss.
      await page.evaluate(() => window.recognizer.onresult({results: [{isFinal: true, 0: {transcript: "hello"}}]}));
      await sample(0);
      await frames();
      await tap(1, "Third person • Stone 0");
      await tap(4, first);
      await tap(8, "Third person • Stone 0");
      assert.deepEqual(await page.evaluate(() => window.turns), ["local", "end", "local", "end", "local"]);
      assert.deepEqual(clips, []);
      assert.deepEqual(errors, []);
      return;
    }
    await page.goto("http://127.0.0.1:8181/host/index.html");
    await start();
    await shot("start");
    await tap(128, "Graphics • Low");
    await tap(512, "Graphics • Medium");
    await tap(512, "Graphics • High");
    await tap(1, "Diagnostics •");
    await shot("diagnostics");
    await tap(4, "Enter the quarry • Low");
    await tap(4, "Third person • Stone 0");
    await shot("quarry");
    await tap(4, "Good to see you up and about.");
    await tap(32, "Mic enabled");
    assert.deepEqual(await page.evaluate(() => window.turns), []);
    await sample(32);
    await expect("Listening");
    await shot("npc");
    await sample(0);
    await page.waitForFunction(() => window.turns.includes("end"));
    assert.deepEqual(await page.evaluate(() => window.turns), ["local", "end"]);
    assert.deepEqual(clips, [require("./village_lines.json")[0].clip + ".mp3"]);
    await tap(8, "Third person • Stone 0");
    await tap(2, "First person • Stone 0");
    await tap(16, "First person • Stone 1");
    await shot("mined");
    await sample(0, false);
    await expect("Controller disconnected");
    await sample(0);
    await frames();
    await expect("Controller disconnected");
    await tap(16, "Low restored");
    await shot("recovery");
    await tap(32, "Chat • offline");
    await shot("chat");
    await tap(8, "Paused");
    await tap(1, "First person • Stone 1");
    await tap(1, "Paused");
    await tap(2, "Enter the quarry • Low");
    await tap(4, "Third person • Stone 1");
    await page.reload();
    await start();
    await tap(4, "Third person • Stone 1");
    await shot("reload");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    for (const file of staged) unlinkSync(file);
    if (fixture) rmdirSync(fixture);
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
