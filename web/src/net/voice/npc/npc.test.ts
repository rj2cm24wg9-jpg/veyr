import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { QUESTS } from "../../../game/data/quests.ts";
import { manifest, voices } from "./manifest.ts";
import { bindXbox, browserLocal, intent, pushToTalk, route, speaker, volume, xboxHeld, type LocalRecognizer } from "./index.ts";

test("every game NPC has a cast, default reply and readable captions", () => {
  const ids = ["play/npcs", "world/zones/kingdom_npcs", "world/zones/mire_npcs", "world/zones/waste_npcs"]
    .flatMap(path => [...readFileSync(new URL("../../../game/" + path + ".ts", import.meta.url), "utf8")
      .matchAll(/\bid:\s*"([^"]+)",\s*name:/g)].map(m => m[1]));
  assert.ok(ids.length >= 41);
  assert.deepEqual(new Set(manifest.map(r => r.npcId)), new Set(ids));
  for (const id of ids) assert.equal(route(id, "hello")?.intent, "greet");
  for (const row of manifest) {
    assert.ok(row.range > 0 && row.questState && row.line.trim() && voices[row.voiceProfile]);
    assert.equal(row.line, row.subtitle);
  }
  for (const q of QUESTS) {
    for (const line of [...q.offer, ...q.thanks])
      assert.ok(manifest.some(r => r.npcId === q.giver && r.line === line));
    for (const step of q.steps) for (const line of step.lines ?? [])
      assert.ok(manifest.some(r => r.npcId === step.npc && r.line === line));
  }
});

test("only supplied state unlocks an offer, speech has no actions", () => {
  const q = QUESTS.find(q => q.offer.length)!;
  assert.equal(route(q.giver, "Hello, any work?", q.id + ":offer")?.line, q.offer[0]);
  assert.equal(route(q.giver, q.id + ":offer any work?")?.questState, "default");
  assert.equal(route("hale", "hello", "flag:gate")?.questState, "flag:gate");
  assert.equal(route("hale", "goodbye", "flag:gate")?.intent, "farewell");
  assert.equal(route("unknown", "hi"), undefined);
  assert.equal(intent("this"), "other");
  assert.equal(intent("Any rumours?"), "advice");
});

test("spatial gain clamps at range and fails closed", () => {
  assert.deepEqual([0, 5, 10, 15, -1, NaN, Infinity].map(d => volume(d, 10)), [1, .25, 0, 0, 0, 0, 0]);
  assert.equal(volume(0, 0), 0);
});

test("caption precedes local clip playback and survives blocked, distant or absent audio", t => {
  const events: (number | string)[] = [];
  const row = route("tanic", "hello")!;
  const voice = speaker((_, line) => events.push(line), [{ ...row, file: "a".repeat(64) + ".mp3" }]);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "Audio", previous);
    else Reflect.deleteProperty(globalThis, "Audio");
  });
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: class {
    volume = 0;
    play() { events.push(this.volume); return Promise.reject(Error("blocked")); }
    pause() {}
  } });
  const near = { npcId: "tanic", distance: 5 };
  voice.reply(near, "hello");
  voice.reply({ ...near, distance: 100 }, "hello");
  voice.play(near, "Dynamic progress");
  assert.deepEqual(events, [row.line, .25, row.line, "Dynamic progress"]);
});

test("Xbox chord, mic off, single press, release, late results, target changes and revoke", () => {
  const buttons = Array.from({ length: 16 }, (_, i) => ({ pressed: i === 4 || i === 11, touched: false, value: 0 }));
  const pad = { buttons, connected: true, mapping: "standard" as const };
  assert.ok(xboxHeld(pad));
  buttons[4].pressed = false;
  assert.ok(!xboxHeld(pad));
  let id = "mara";
  const events: string[] = [];
  const engines: LocalRecognizer[] = [];
  const mic = pushToTalk(() => ({ npcId: id, distance: 2 }), (_, text) => events.push(text),
    () => events.push("error"), () => {
      const engine = {
        start() { events.push("start"); }, stop() { events.push("stop"); }, abort() { events.push("abort"); },
        onresult: null, onend: null, onerror: null,
      };
      engines.push(engine);
      return engine;
    });
  const final = { results: [{ 0: { transcript: "hi" }, length: 1, isFinal: true }] };
  mic.update(true);
  mic.optIn(true);
  mic.update(true);
  mic.update(false);
  assert.deepEqual(events, []);
  mic.update(true);
  mic.update(true);
  mic.update(false);
  engines[0].onresult!(final);
  engines[0].onresult!(final);
  mic.update(true);
  id = "sera";
  engines[1].onresult!(final);
  mic.update(false);
  mic.update(true);
  mic.optIn(false);
  engines[2].onresult!(final);
  assert.deepEqual(events, ["start", "stop", "abort", "hi", "start", "abort", "start", "abort"]);
});

test("unavailable local STT offers text fallback", () => {
  let failed = false;
  const mic = pushToTalk(() => ({ npcId: "sera", distance: 1 }), () => assert.fail(),
    () => { failed = true; }, () => undefined);
  mic.optIn(true);
  mic.update(true);
  assert.ok(failed);
});

test("Xbox focus loss aborts immediately and holding through return never starts the mic", () => {
  let tick!: FrameRequestCallback;
  const host = Object.assign(new EventTarget(), {
    document: { hasFocus: () => true },
    requestAnimationFrame(fn: FrameRequestCallback) { tick = fn; return 1; },
    cancelAnimationFrame() {},
  });
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { buttons, connected: true, mapping: "standard" } as unknown as Gamepad;
  const events: string[] = [];
  const mic = pushToTalk(() => ({ npcId: "sera", distance: 1 }), () => assert.fail(),
    () => assert.fail(), () => ({
      start() { events.push("start"); }, stop() { events.push("stop"); }, abort() { events.push("abort"); },
      onresult: null, onend: null, onerror: null,
    }));
  mic.optIn(true);
  const dispose = bindXbox(mic, () => pad, host as unknown as Window);
  buttons[4].pressed = buttons[11].pressed = true;
  tick(1);
  host.dispatchEvent(new Event("blur"));
  tick(2);
  buttons[11].pressed = false;
  tick(3);
  buttons[11].pressed = true;
  tick(4);
  host.dispatchEvent(new Event("gamepaddisconnected"));
  dispose();
  assert.deepEqual(events, ["start", "abort", "start", "abort"]);
});

test("recognition refuses cloud-only engines and explicitly requests local processing", t => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "SpeechRecognition");
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "SpeechRecognition", previous);
    else Reflect.deleteProperty(globalThis, "SpeechRecognition");
  });
  class CloudOnly { start() { assert.fail("must never start cloud recognition"); } }
  Object.defineProperty(globalThis, "SpeechRecognition", { configurable: true, value: CloudOnly });
  assert.equal(browserLocal(), undefined);
  class Offline extends CloudOnly { processLocally = false; }
  Object.defineProperty(globalThis, "SpeechRecognition", { configurable: true, value: Offline });
  const engine = browserLocal();
  assert.ok(engine instanceof Offline);
  assert.equal(engine.processLocally, true);
});

test("Second Bell spoken questions follow the active beat without unlocking later clues", () => {
  const wife = "miners_wife";
  assert.match(route("tanic", "How do I make a knife?")!.line, /Two flint and a stick/);
  assert.match(route("tanic", "What's knocking under the hill?", "edge")!.line, /A sharp edge first/);
  assert.match(route("tanic", "Where's the Green Gate?", "flag:cookie")!.line, /Kingsbridge/);
  assert.doesNotMatch(route("tanic", "Where's the Green Gate? flag:cookie")!.line, /Kingsbridge/);
  assert.match(route(wife, "What does the second bell mean?")!.line, /everybody's home/);
  assert.match(route(wife, "His lunch tin?")!.line, /bring it home/);
  assert.match(route(wife, "Where is his tin?", "bell:home")!.line, /still down there/);
  assert.match(route(wife, "Did you hear the knocks?", "bell:knocks")!.line, /Three knocks/);
  assert.equal(route(wife, "goodbye, I'll look for the tin", "bell:lunch")!.intent, "farewell");
});

test("Bram and the Warden refer to the same supplied reaction, never a new gate", () => {
  const after = route("bramble", "What happened to Bram?", "news:bram")!;
  assert.match(after.line, /Warden fell/);
  assert.equal(route("bramble", "The forest warden?", "news:bram"), after);
  assert.notEqual(route("bramble", "Bram? news:bram"), after);
  assert.match(route("elspeth", "Boe's red collar?", "q_collar:offer")!.line, /black cocker/);
  assert.doesNotMatch(route("elspeth", "Boe's red collar?")!.line, /black cocker/);
});
