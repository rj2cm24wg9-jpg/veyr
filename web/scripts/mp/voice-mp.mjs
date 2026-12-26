// Proximity voice between two real game clients on the local realm: real WebRTC, with Chromium's FAKE microphone (a
// beep). One client is a phone-sized touch screen, one a computer. Same machine, so it says nothing about home
// networks, a real microphone, an iPhone or a console.
//   npm run mp:build && node scripts/mp/voice-mp.mjs [--out dir]
import { mkdirSync } from "node:fs";
import { arg, tap } from "../lib/harness.mjs";
import { startStack } from "./driver.mjs";

const out = arg("out", "scripts/mp/out");
mkdirSync(out, { recursive: true });
const results = [];
const check = (name, ok, note = "") => { results.push(!!ok); console.log(`${ok ? "ok  " : "FAIL"} ${name}${note !== "" ? "  " + (typeof note === "string" ? note : JSON.stringify(note)) : ""}`); };
const until = async (fn, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn().catch(() => null); if (v) return v; await new Promise((r) => setTimeout(r, 200)); } return null; };
const stack = await startStack({ realmPort: 8799, webPort: 4186 });
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const client = async (o, allow = true) => {
  const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
  const ctx = await browser.newContext({ ...o, permissions: allow ? ["microphone"] : [] });
  // nothing but this machine may be reached
  await ctx.route((u) => !["127.0.0.1", "localhost"].includes(new URL(u).hostname), (r) => r.abort());
  await ctx.addInitScript((platform) => {
    localStorage.setItem("veyrmarch.hint", "1"); localStorage.setItem("veyrmarch.quality", "low"); localStorage.setItem("veyrmarch.muted", "1"); localStorage.setItem("veyrmarch.platform", platform);
    window.__draw = false;
    for (const f of ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced", "drawRangeElements"]) { const real = WebGL2RenderingContext.prototype[f]; WebGL2RenderingContext.prototype[f] = function (...a) { if (window.__draw) return real.apply(this, a); }; }
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    window.__asked = [];
    // two networks that cannot meet: only a relay may be used, and there is none
    const PC = window.RTCPeerConnection;
    window.RTCPeerConnection = class extends PC { constructor(c) { super(window.__norelay ? { ...c, iceTransportPolicy: "relay" } : c); } };
    navigator.mediaDevices.getUserMedia = async (c) => { if (window.__hang) return new Promise(() => {}); if (window.__refuse) throw new DOMException("refused", "NotAllowedError"); const s = await real(c); window.__asked.push(...s.getTracks()); return s; };
  }, o.hasTouch ? "mobile" : "desktop");
  const page = await ctx.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { browser, page, errors, V: (f, ...a) => page.evaluate(([f, a]) => window.__veyr[f](...a), [f, a]), voice: () => page.evaluate(() => window.__veyrVoice()) };
};
const a = await client({ viewport: { width: 1280, height: 720 } });
const b = await client({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
const enter = async (c, name, code) => {
  await c.page.goto(stack.url);
  await tap(c.page, /^Play/);
  return until(async () => {
    if ((await c.page.evaluate(() => window.__veyr?.state?.().mode)) === "play") return true;
    if (await c.page.$(".vm-creator:not(.vm-select) input")) { await c.page.fill(".vm-creator:not(.vm-select) input", name, { timeout: 3000 }).catch(() => {}); await tap(c.page, /^Create$/, { optional: true }); }
    else if (code && (await c.page.$(".vm-codein"))) { await c.page.fill(".vm-codein", code, { timeout: 3000 }).catch(() => {}); await tap(c.page, /^Join$/, { optional: true }); }
    else if (await c.page.$(".vm-select")) (await tap(c.page, /^Play$/, { optional: true })) || (await tap(c.page, /^New Character$/, { optional: true }));
    else (code && (await tap(c.page, /^Join World$/, { optional: true }))) || (!code && (await tap(c.page, /^Enter World$/, { optional: true }))) || (await tap(c.page, /^Play$/, { optional: true })) || (!code && (await tap(c.page, /^(New World|Create)/, { optional: true })));
    await c.page.waitForTimeout(500);
    return false;
  }, 120000);
};
const open = async (c) => { await c.V("press", "pause"); await c.page.waitForSelector(".vm-settings .vm-voice"); await c.page.evaluate(() => document.querySelector(".vm-settings .vm-voice").scrollIntoView({ block: "center" })); };
const set = (c, key) => c.page.evaluate((k) => document.querySelector(`[data-voice="${k}"]`).click(), key);
const close = (c) => c.V("press", "resume");
const shot = async (c, n) => { await c.page.evaluate(() => { window.__draw = true; }); await c.page.waitForTimeout(2500); await c.page.screenshot({ path: `${out}/${n}.png` }); await c.page.evaluate(() => { window.__draw = false; }); };
/** bytes of the other player's sound that have arrived, and how loud they are being played */
const calls = (c) => c.page.evaluate(() => window.__veyrVoice().people);

try {
  check("computer makes a world", await enter(a, "Bram"));
  const code = await until(() => a.page.evaluate(() => window.__veyr.online()?.code ?? null), 10000);
  check("phone joins it", await enter(b, "Wren", code));
  await a.V("god", true); await b.V("god", true);
  const home = await a.V("state");
  await b.V("teleport", home.x, home.z + 3, "over");
  check("voice starts off, microphone untouched", (await a.voice()).on === false && (await a.page.evaluate(() => window.__asked.length)) === 0);
  const extras = () => a.page.evaluate(() => [...document.querySelectorAll("button")].filter((x) => /^(talk|voice chat)$/i.test(x.textContent.trim())).length);
  check("no talk or voice button on the play screen", (await extras()) === 0);

  await open(a); await set(a, "on");
  check("on in Settings: the microphone opens", await until(async () => (await a.voice()).mic === "on" && (await a.voice()).sending, 10000));
  await a.page.waitForTimeout(6000);
  check("one side on: no call, nothing sent to anyone", (await calls(a)).every((p) => !p.connected) && (await b.page.evaluate(() => window.__asked.length)) === 0);
  await open(b); await set(b, "on");
  const up = await until(async () => (await calls(a)).some((p) => p.connected) && (await calls(b)).some((p) => p.connected), 30000);
  check("both on: a call is set up over the room", !!up);
  check("tester's line: the microphone is proven working, not just open", !!(await until(async () => /^MIC WORKING/.test((await a.voice()).test), 15000)), (await a.voice()).test);
  check("the phone hears it (sound is arriving)", await until(async () => (await calls(b)).some((p) => p.speaking), 15000));
  await shot(b, "voice-01-phone-settings");
  await close(a); await close(b);
  check("the mark is over the speaker's head on the phone", await until(() => b.page.evaluate(() => [...document.querySelectorAll(".vm-plate.vm-speaking")].some((e) => /Bram/.test(e.textContent))), 15000));
  const clear = await b.page.evaluate(() => {
    const r = (q) => document.querySelector(q)?.getBoundingClientRect();
    const chip = r(".vm-voice-chip"), stick = r(".vm-stick-ghost");
    return !!chip && chip.height > 0 && !!stick && (chip.bottom <= stick.top || chip.right <= stick.left || chip.left >= stick.right);
  });
  check("phone: the Mic on label stands clear of the movement stick", clear);
  await shot(b, "voice-02-phone-play");
  await b.V("teleport", home.x, home.z + 80, "over");
  check("out of range: the call is dropped", await until(async () => (await calls(b)).every((p) => !p.connected && !p.speaking), 20000));
  await b.V("teleport", home.x, home.z + 3, "over");
  check("back in range: called again and heard", await until(async () => (await calls(b)).some((p) => p.connected && p.speaking), 40000));

  await open(b); await set(b, "off");
  check("off in Settings: the microphone itself stops and the call ends", await until(async () => (await b.page.evaluate(() => window.__asked.every((t) => t.readyState === "ended"))) && (await calls(a)).every((p) => !p.connected), 15000));
  await b.page.evaluate(() => { window.__refuse = true; });
  await set(b, "on");
  check("refused microphone: says so and keeps listening", await until(async () => { const v = await b.voice(); return v.mic === "denied" && v.on && v.people.some((p) => p.speaking); }, 40000), (await b.voice()).mic);
  await shot(b, "voice-03-phone-refused");
  await close(b);

  const chip = (c) => c.page.evaluate(() => { const e = document.querySelector(".vm-voice-chip"); return e && !e.hidden ? e.textContent : ""; });
  const note = (c) => c.page.evaluate(() => document.querySelector(".vm-voice-note")?.textContent ?? "");
  const press = (c, text) => c.page.evaluate((t) => [...document.querySelectorAll(".vm-voice-people button")].find((x) => x.textContent === t)?.click(), text);
  const hears = (c, ms = 40000) => until(async () => (await calls(c)).some((p) => p.connected && p.speaking), ms);

  check("refused: the play screen says so", /Mic refused: listening only/.test(await chip(b)), await chip(b));
  await b.page.evaluate(() => { window.__veyrXbox = { shell: "test", model: "Xbox" }; });
  await open(b);
  check("refused by the Xbox app: it says the app is why", !!(await until(async () => /^Listen-only: this Xbox app/.test(await note(b)), 5000)), await note(b));
  await shot(b, "voice-04-shell-refused");
  // a package that never answers at all
  await b.page.evaluate(() => { window.__refuse = false; window.__hang = true; });
  await set(b, "off"); await set(b, "on");
  check("Xbox app gives no answer: it does not wait for ever", !!(await until(async () => (await b.voice()).mic === "failed", 20000)) && /^Listen-only: this Xbox app/.test(await note(b)), await note(b));
  await close(b);
  check("listen-only: the play screen says so and the others are still heard", /Xbox app: listening only/.test(await chip(b)) && !!(await hears(b)), await chip(b));
  await shot(b, "voice-08-shell-listen-only");
  check("tester's line: listen-only, and the other player was heard", /^LISTEN-ONLY \(failed: no answer\); heard another player: yes$/.test((await b.voice()).test), (await b.voice()).test);
  // the way a tester gets it on the console: View and Menu held
  await b.page.evaluate(() => { window.__pads = navigator.getGamepads; const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: i === 8 || i === 9, touched: false, value: i === 8 || i === 9 ? 1 : 0 })); navigator.getGamepads = () => [{ connected: true, id: "test pad", index: 0, mapping: "standard", axes: [0, 0, 0, 0], buttons, timestamp: performance.now() }]; });
  const shown = await until(() => b.page.evaluate(() => document.querySelector(".vm-diag pre")?.textContent), 15000);
  await b.page.evaluate(() => { navigator.getGamepads = window.__pads; });
  check("View + Menu shows the tester's line at the top of the diagnostics", /^Veyrmarch diagnostics\nmic test: LISTEN-ONLY \(failed: no answer\); heard another player: yes\n/.test(shown ?? ""), (shown ?? "").split("\n").slice(0, 3));
  await shot(b, "voice-09-diagnostics");
  await b.page.evaluate(() => document.querySelector(".vm-diag button")?.click());
  // View also opens the backpack underneath (the controller lane's binding): one more close gets back to play
  await b.page.waitForTimeout(1000);
  const left = (await b.V("state")).mode;
  if (left !== "play") await b.page.keyboard.press("Escape");
  check("closing the diagnostics and what View opened gets back to play", !!(await until(async () => (await b.V("state")).mode === "play", 10000)), left);
  await open(b);
  await b.page.evaluate(() => { window.__hang = false; });
  await b.page.evaluate(() => { delete window.__veyrXbox; window.__refuse = false; });
  await set(b, "off"); await set(b, "on"); await close(b);
  check("allowed again: microphone back", !!(await until(async () => (await b.voice()).mic === "on", 15000)));

  await a.page.evaluate(() => window.__asked.at(-1).stop());
  check("a microphone taken away is opened again", !!(await until(() => a.page.evaluate(() => window.__asked.at(-1).readyState === "live" && window.__veyrVoice().mic), 10000)));
  check("and is heard again", !!(await hears(b)));

  // the page does not run at all for a while, as when a console puts the game away
  await a.page.evaluate(() => { const until = Date.now() + 14000; while (Date.now() < until); });
  check("after a freeze the call is made afresh", !!(await hears(b, 60000)) && !!(await hears(a, 60000)));
  check("and the setting is still on", (await a.voice()).on === true && (await a.voice()).mic === "on");

  for (const c of [a, b]) await c.page.evaluate(() => { window.__norelay = true; });
  await open(b); await set(b, "off"); await set(b, "on"); await close(b);
  check("no path between the two: the play screen says so", !!(await until(async () => /No voice link: Wren/.test(await chip(a)), 60000)), await chip(a));
  await open(a);
  check("and Settings says why", !!(await until(() => a.page.evaluate(() => /no relay/.test(document.querySelector(".vm-voice-trouble")?.textContent ?? "")), 10000)));
  await a.page.evaluate(() => document.querySelector(".vm-voice-people").scrollIntoView({ block: "center" }));
  await shot(a, "voice-05-no-link");
  await close(a);
  await shot(b, "voice-06-no-link-play");
  for (const c of [a, b]) await c.page.evaluate(() => { window.__norelay = false; });
  check("a path appears: the call connects and the warning goes", !!(await until(async () => (await calls(a)).some((p) => p.connected && !p.trouble) && !/No voice link/.test(await chip(a)), 90000)));

  await open(a); await press(a, "Mute Wren"); await close(a);
  check("mute takes", !!(await until(async () => (await calls(a)).some((p) => p.muted), 5000)));
  // the Xbox shell's suspend: pagehide, then nothing runs for a while, and no pageshow afterwards
  const suspend = (c) => c.page.evaluate(() => { window.dispatchEvent(new Event("pagehide")); const until = Date.now() + 14000; while (Date.now() < until); });
  await suspend(a);
  check("muted through a suspend: still on, still muted, called again", !!(await until(async () => { const v = await a.voice(); return v.on && v.mic === "on" && v.people.some((p) => p.connected && p.muted); }, 60000)));
  await open(a); await set(a, "off"); await close(a);
  const tracks = await a.page.evaluate(() => window.__asked.length);
  await suspend(a);
  await a.page.waitForTimeout(8000);
  const off = await a.voice();
  check("off through a suspend: stays off, microphone not opened, no call", off.on === false && off.mic === "off" && off.people.every((p) => !p.connected) && (await a.page.evaluate((n) => window.__asked.length === n && window.__asked.every((t) => t.readyState === "ended"), tracks)));
  await open(a); await set(a, "on"); await close(a);
  check("back on: the mute is still there", !!(await until(async () => (await calls(a)).some((p) => p.connected && p.muted), 60000)));
  check("the muted player's page reloads and rejoins", await enter(b, "Wren", code));
  await b.V("god", true); await b.V("teleport", home.x, home.z + 3, "over");
  check("still muted after they rejoin, and they can still hear", !!(await until(async () => (await calls(a)).some((p) => p.connected && p.muted), 60000)) && !!(await hears(b, 60000)));
  await open(a); await press(a, "Block Wren");
  check("block: the call ends for both, with no network warning", !!(await until(async () => (await calls(a)).some((p) => p.blocked && !p.connected) && (await calls(b)).every((p) => !p.connected && !p.trouble), 20000)));
  await a.page.waitForTimeout(12000);
  check("blocked stays blocked", (await calls(b)).every((p) => !p.connected && !p.trouble) && !/No voice link/.test(await chip(b)));
  await a.page.evaluate(() => document.querySelector(".vm-voice-people").scrollIntoView({ block: "center" }));
  await shot(a, "voice-07-blocked");
  await press(a, "Unblock Wren"); await close(a);
  check("unblocked: they hear each other again", !!(await hears(a, 90000)) && !!(await hears(b, 90000)));

  await a.V("press", "title");
  check("leaving the world stops the microphone, and the setting is kept", await until(() => a.page.evaluate(() => window.__asked.every((t) => t.readyState === "ended") && !window.__veyrVoice().room && window.__veyrVoice().on), 15000));
} catch (e) {
  check("ran to the end", false, String(e).slice(0, 300));
  await shot(b, "voice-stop").catch(() => {});
}
check("no page errors", a.errors.length + b.errors.length === 0, [...a.errors, ...b.errors].slice(0, 3));
console.log(`${results.filter(Boolean).length}/${results.length} (fake microphone, one machine, local realm)`);
await a.browser.close(); await b.browser.close();
stack.stop();
process.exit(results.every(Boolean) ? 0 : 1);
