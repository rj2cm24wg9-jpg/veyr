import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { DialogueCtx, Graph } from "../game/systems/dialogue/dialogue.ts";
import type { Scene } from "./banter.ts";
import { captions, readingSeconds } from "./captions.ts";
import { lineKey } from "./key.ts";
import { record } from "./pack.ts";
import { LEAN, Speaker, type Desk } from "./speaker.ts";
import { Speech, type Host, type Person } from "./speech.ts";

// ---------------------------------------------------------------- as much of a browser as speech touches

const param = (value = 1) => ({
  value,
  setValueAtTime(v: number) { this.value = v; }, linearRampToValueAtTime(v: number) { this.value = v; }, setTargetAtTime(v: number) { this.value = v; },
  setValueCurveAtTime() {}, cancelScheduledValues() {},
});
const node = (to: unknown[] = []) => ({ to, connect(d: unknown) { to.push(d); return d; }, disconnect() {} });
type Source = { buffer: { url: string }; onended: (() => void) | null; stopped: boolean };
class Sound {
  currentTime = 0;
  destination = node();
  listener = {};
  state = "running";
  sources: Source[] = [];
  panners: { positionX: { value: number }; positionY: { value: number }; positionZ: { value: number } }[] = [];
  async resume() {}
  createGain() { return { ...node(), gain: param() }; }
  createPanner() {
    const p = { ...node(), panningModel: "", distanceModel: "", refDistance: 1, maxDistance: 1, rolloffFactor: 1, positionX: param(0), positionY: param(0), positionZ: param(0) };
    this.panners.push(p);
    return p;
  }
  createBufferSource() {
    const s = { ...node(), buffer: null as never, loop: false, playbackRate: param(), onended: null as (() => void) | null, stopped: false, start() {}, stop() { s.stopped = true; } };
    this.sources.push(s);
    return s;
  }
  decodeAudioData(d: ArrayBuffer, ok: (b: unknown) => void) { ok({ duration: 1, url: new TextDecoder().decode(d) }); }
  /** the files played, in order */
  get played() { return this.sources.map((s) => s.buffer.url.replace(/^\/audio\/voice\/(\w+)\/.*$/, "$1")); }
}
const desk = (s: Sound) => ({ ctx: s, out: node(), room: node(), amb: s.createGain(), mus: s.createGain(), rec: s.createGain() }) as unknown as Desk & { amb: { gain: { value: number } }; mus: { gain: { value: number } }; rec: { gain: { value: number } } };

const saved: Record<string, PropertyDescriptor | undefined> = {};
const put = (name: string, value: unknown) => {
  if (!(name in saved)) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
};
let fetched: string[] = [];
beforeEach(() => {
  fetched = [];
  put("document", { createElement: () => ({ canPlayType: () => "probably" }), querySelector: () => null });
  put("fetch", async (url: string) => { fetched.push(url); return { ok: true, arrayBuffer: async () => new TextEncoder().encode(url).buffer }; });
});
afterEach(() => {
  captions.wipe();
  for (const [name, d] of Object.entries(saved)) {
    if (d) Object.defineProperty(globalThis, name, d);
    else delete (globalThis as Record<string, unknown>)[name];
    delete saved[name];
  }
});
const settle = () => new Promise((r) => setTimeout(r, 0));

// ---------------------------------------------------------------- a village of three

const person = (id: string, name: string, x: number, z: number): Person => ({
  def: { id, name, stops: [{ x, z }], speed: 1 }, zone: "over", indoors: false, talkT: 0, hail: "", nextHail: "", chat: null, quiet: false, x, y: 0, z,
  call(text) { (this as { hail: string }).hail = text; },
});
const GRAPH: Graph = {
  npc: "mara", start: [{ to: "hello" }],
  nodes: { hello: { lines: ["Well?"], choices: [{ text: "Yes.", to: "yes" }, { text: "No.", to: "no", if: { flag: "never" } }, { text: "Bye.", to: null }] }, yes: { lines: ["Good.", "Then go."] }, no: { lines: ["Bad."] } },
};
const CHAT: Scene = { id: "chat", cast: ["mara", "corrin"], at: [0, 0], lines: [["mara", "One."], ["corrin", "Two."], ["mara", "Three."]] };
const x: DialogueCtx = { flag: () => false, said: () => false, questDone: () => false, questActive: () => false, night: false, count: () => 0, kills: () => 0, level: 1 };

class Game implements Host {
  sound = new Sound();
  speech: Desk | null = desk(this.sound);
  muted = false;
  volume = { master: 1, voice: 0.8, boss: 0.9 };
  me = { x: 1, z: 1 };
  mara = person("mara", "Mara", 0, 0);
  corrin = person("corrin", "Corrin", 2, 0);
  twin = person("guard2", "Kingdom guard", 3, 0);
  people = [this.mara, this.corrin, person("guard1", "Kingdom guard", 90, 0), this.twin];
  zone = "over";
  mode = "play";
  night = false;
  calm = true;
  talk: { name: string } | null = null;
  queue: string[] = [];
  dlg: Host["dlg"] = null;
  words = "";
  foe: ReturnType<Host["boss"]> = null;
  shouts: [string, number, number, number, string][] = [];
  seen = true;
  heard: string[] = [];
  told: string[] = [];
  audio: Host["audio"];
  constructor() {
    const g = this;
    this.audio = { get speech() { return g.speech; }, get muted() { return g.muted; }, get volume() { return g.volume; }, tells: null };
  }
  ctx = () => x;
  boss = () => this.foe;
  crowd = (each: (id: string, x: number, y: number, z: number, t: string) => void) => { for (const s of this.shouts) each(...s); };
  plate = () => this.seen;
  hear = (id: string) => void this.heard.push(id);
  tell = (id: string) => void this.told.push(id);
  way: Host["way"] = (_from, to) => [to];
  /** open the talk panel on these words */
  say(name: string, words: string) { this.mode = "talk"; this.talk = { name }; this.words = words; }
  close() { this.mode = "play"; this.talk = null; this.words = ""; }
}
const said = (who: string, ...lines: string[]): [string, string] => [who, lines.map((t) => record(lineKey(who, t), 2, 1)).join("")];
const PACK = Object.fromEntries([
  said("mara", "Well?", "Good.", "Then go.", "One.", "Three.", "What?"), said("corrin", "Two."), said("guard2", "Halt."), said("bram", "The roots answer."), said("crowd_f1", "Morning."),
]);
const start = (g: Game, o: { scenes?: Scene[]; rand?: () => number; pack?: Record<string, string> } = {}) => new Speech(g, { pack: PACK, scenes: [], shown: () => g.words, rand: () => 0, ...o });
const run = async (s: Speech, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds - 1e-9; t += 0.1) { s.tick(0.1); each?.(); await settle(); }
};

describe("the talk panel", () => {
  it("speaks the words on it from where they stand, leans on the music, and is quiet once they are gone", async () => {
    const g = new Game(), s = start(g), d = g.speech as ReturnType<typeof desk>;
    g.say("Mara", "Well?");
    await run(s, 0.2);
    assert.deepEqual(g.sound.played, ["mara"]);
    const p = g.sound.panners[0];
    assert.deepEqual([p.positionX.value, p.positionY.value, p.positionZ.value], [0, 1.5, 0]);
    assert.equal(d.mus.gain.value, LEAN.talk.mus);
    assert.equal(g.mara.quiet, false, "the hands go with the words");
    await run(s, 2.2);
    assert.equal(d.mus.gain.value, 1);
    assert.equal(g.mara.quiet, true, "and are still while they listen");
    g.close();
    await run(s, 0.1);
    assert.equal(g.mara.quiet, false);
    assert.ok(g.sound.sources[0].stopped);
  });
  it("has the next words ready: what is queued, or the first of every open answer", async () => {
    const g = new Game(), s = start(g);
    g.dlg = { g: GRAPH, node: "hello" };
    g.say("Mara", "Well?");
    await run(s, 0.2);
    assert.equal(fetched.length, 2, "her words, and the one answer that is open and leads somewhere");
    g.queue = ["Then go."];
    g.words = "Good.";
    await run(s, 0.2);
    assert.equal(fetched.length, 3);
    assert.deepEqual(g.sound.played, ["mara", "mara"]);
  });
  it("cuts off a line that is skipped, and never plays one that comes too late", async () => {
    const g = new Game(), s = start(g);
    g.say("Mara", "Well?");
    await run(s, 0.1);
    g.words = "Good.";
    await run(s, 0.1);
    assert.ok(g.sound.sources[0].stopped);
    // a slow answer: by the time it arrives the talk is somewhere else
    let arrive = () => {};
    globalThis.fetch = (() => new Promise((ok) => { arrive = () => ok({ ok: true, arrayBuffer: async () => new ArrayBuffer(0) } as Response); })) as typeof fetch;
    g.words = "What?";
    await run(s, 0.1);
    g.words = "Nothing we have recorded.";
    await run(s, 0.1);
    arrive();
    await run(s, 0.1);
    assert.equal(g.sound.sources.length, 2);
  });
  it("leaves the music alone for a voice that never comes, and does not wait for it for ever", async () => {
    const g = new Game(), s = start(g), d = g.speech as ReturnType<typeof desk>, limits: unknown[] = [];
    g.foe = { x: 5, y: 0, z: 5, def: { id: "bram" } };
    globalThis.fetch = (async (_: string, o?: RequestInit) => { limits.push(o?.signal); throw new TypeError("offline"); }) as typeof fetch;
    g.say("Mara", "Well?");
    s.boss("The roots answer.");
    await run(s, 0.5);
    assert.deepEqual([d.mus.gain.value, d.rec.gain.value, g.sound.sources.length], [1, 1, 0]);
    assert.ok(limits.length && limits.every((l) => l instanceof AbortSignal), "a request that has gone quiet would hold up all the others");
  });
  it("only reads what nobody has recorded, for about as long as it takes to say", async () => {
    const g = new Game(), s = start(g), words = "Not a word of this has been recorded, as it happens.";
    g.say("Mara", words);
    await run(s, 0.3);
    assert.equal(g.mara.quiet, false);
    await run(s, readingSeconds(words));
    assert.equal(g.mara.quiet, true);
    assert.deepEqual([g.sound.sources.length, fetched.length], [0, 0]);
  });
  it("is the nearer of two people with one name, and nobody when it is a sign that speaks", async () => {
    const g = new Game(), s = start(g);
    g.say("Kingdom guard", "Halt.");
    await run(s, 0.2);
    assert.deepEqual(g.sound.played, ["guard2"]);
    g.say("Ruined shrine", "Well?");
    await run(s, 0.2);
    assert.equal(g.sound.sources.length, 1);
    assert.equal(g.twin.quiet, false);
  });
});

describe("without sound", () => {
  for (const [why, off] of [["before the first tap", (g: Game) => (g.speech = null)], ["while muted", (g: Game) => (g.muted = true)], ["with their sliders at nothing", (g: Game) => (g.volume = { master: 1, voice: 0, boss: 0 })], ["with the whole game turned down", (g: Game) => (g.volume = { master: 0, voice: 1, boss: 1 })]] as const)
    it(`nothing is fetched ${why}, and everything still happens`, async () => {
      const g = new Game();
      off(g);
      const s = start(g, { scenes: [CHAT] });
      g.say("Mara", "Well?");
      await run(s, 0.3);
      g.close();
      g.mara.call("What?", 2);
      await run(s, 25);
      assert.deepEqual(g.heard, ["chat"]);
      assert.equal(s.boss("The roots answer."), 0);
      assert.deepEqual([fetched.length, g.sound.sources.length], [0, 0]);
    });
  it("an empty pack is a silent game, and asks for nothing", async () => {
    const g = new Game(), s = start(g, { pack: {}, scenes: [CHAT] });
    g.say("Mara", "Well?");
    await run(s, 0.3);
    g.close();
    await run(s, 25);
    assert.deepEqual(g.heard, ["chat"]);
    assert.equal(fetched.length, 0);
  });
});

describe("greetings, goodbyes and the crowd", () => {
  it("are said as they are read, once each", async () => {
    const g = new Game(), s = start(g);
    g.mara.call("What?", 2);
    g.shouts = [["stall-sweeper", 4, 1.7, 4, "Morning."], ["nobody we know", 5, 1.7, 5, "Morning."]];
    await run(s, 0.5);
    assert.deepEqual(g.sound.played, ["mara", "crowd_f1"]);
    // still up over her head when a short talk is over: that is the same greeting
    g.say("Mara", "Well?");
    await run(s, 0.5);
    g.close();
    await run(s, 0.5);
    assert.deepEqual(g.sound.played, ["mara", "crowd_f1", "mara"]);
  });
  it("go on when somebody else with the same voice says something", async () => {
    const g = new Game(), s = start(g);
    g.shouts = [["stall-sweeper", 4, 1.7, 4, "Morning."]];
    await run(s, 0.3);
    g.shouts.push(["lane-carrier", 20, 1.7, 4, "Morning."]);
    await run(s, 0.3);
    assert.deepEqual(g.sound.played, ["crowd_f1", "crowd_f1"]);
    assert.deepEqual(g.sound.sources.map((q) => q.stopped), [false, false]);
  });
  it("a goodbye follows you out of a talk, and not every time", async () => {
    const g = new Game(), s = start(g, { rand: () => 0.1 });
    g.say("Mara", "Well?");
    await run(s, 0.3);
    g.close();
    await run(s, 2);
    assert.ok(g.mara.hail, "called after you");
    const words = g.mara.hail;
    (g.mara as { hail: string }).hail = "";
    g.say("Mara", "Well?");
    await run(s, 0.3);
    g.close();
    await run(s, 5);
    assert.equal(g.mara.hail, "", `not "${words}" again so soon`);
  });
});

describe("a boss", () => {
  it("is heard over everything, from where he stands; one who is only read takes no time", async () => {
    const g = new Game(), s = start(g), d = g.speech as ReturnType<typeof desk>;
    g.foe = { x: 5, y: 0, z: 5, def: { id: "bram" } };
    assert.equal(s.boss("The roots answer."), 2);
    await run(s, 0.2);
    assert.deepEqual(g.sound.played, ["bram"]);
    assert.equal(d.rec.gain.value, LEAN.boss.rec);
    assert.equal(s.boss("Kneel."), 0);
  });
  it("has his lines read by the device until they are recorded, as loud as the sliders say and not while muted", async () => {
    const g = new Game(), s = start(g), read: [string, number][] = [];
    let hushed = 0;
    put("SpeechSynthesisUtterance", class { text: string; volume = 1; constructor(text: string) { this.text = text; } });
    put("speechSynthesis", { speak: (u: { text: string; volume: number }) => void read.push([u.text, Math.round(u.volume * 100) / 100]), cancel: () => void hushed++ });
    g.foe = { x: 5, y: 0, z: 5, def: { id: "bram" } };
    g.volume = { master: 0.5, voice: 1, boss: 1 };
    s.boss("Kneel.");
    s.boss("The roots answer.");
    assert.deepEqual(read, [["Kneel.", 0.5]], "and never one that is");
    g.muted = true;
    s.boss("Kneel.");
    g.muted = false;
    g.volume.boss = 0;
    s.boss("Kneel.");
    assert.equal(read.length, 1);
    s.end();
    assert.equal(hushed, 1, "nor does it go on over the title");
  });
});

describe("people talking among themselves", () => {
  it("are heard in turn, told to friends once, and remembered", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] }), d = g.speech as ReturnType<typeof desk>;
    let leaned = 0;
    await run(s, 25, () => { if (d.mus.gain.value === LEAN.near.mus) leaned++; });
    assert.deepEqual(g.sound.played, ["mara", "corrin", "mara"]);
    assert.deepEqual([g.told, g.heard], [["chat"], ["chat"]]);
    assert.ok(leaned > 30, "a little quieter while they talk");
    assert.equal(g.mara.chat, null, "and let go afterwards");
  });
  it("are put at the foot of the screen while they cannot be seen", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] }), shown: string[] = [];
    g.seen = false;
    await run(s, 25, () => { for (const c of captions.snapshot()) if (shown.at(-1) !== `${c.name}: ${c.text}`) shown.push(`${c.name}: ${c.text}`); });
    assert.deepEqual(shown, ["Mara: One.", "Corrin: Two.", "Mara: Three."]);
    assert.equal(captions.snapshot().length, 0);
  });
  it("keep their line while you look in your bag, and it can be read when you are back", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] }), texts = () => captions.snapshot().map((c) => c.text);
    g.seen = false;
    while (!texts().length) await run(s, 0.1);
    g.mode = "bag";
    await run(s, 5);
    assert.deepEqual(texts(), [], "not over the bag");
    g.mode = "play";
    await run(s, 0.6);
    assert.deepEqual(texts(), ["One."]);
  });
  it("have their words fetched while they walk over, and on a slow line are read sooner than talk over each other", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] });
    let t = 0;
    const coming: { at: number; come: () => void }[] = [], step = () => { t += 0.1; for (const c of coming) if (t >= c.at) c.come(); };
    globalThis.fetch = ((url: string) => new Promise((ok) => {
      fetched.push(url);
      coming.push({ at: t + 2, come: () => ok({ ok: true, arrayBuffer: async () => new TextEncoder().encode(url).buffer } as Response) });
    })) as typeof fetch;
    while (s.state.banter.on === "rest") await run(s, 0.1, step);
    assert.equal(fetched.length, 3, "before anybody has said a word");
    await run(s, 25, step);
    assert.deepEqual(g.heard, ["chat"]);
    assert.deepEqual(g.sound.played, ["corrin", "mara"], "the first came while the next would have been talking");
  });
  it("break off to answer you, and the answer is heard", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] });
    g.say("Mara", "Well?");
    await run(s, 0.3); // so it is there at once the next time
    g.close();
    while (s.state.banter.line < 0) await run(s, 0.1);
    assert.deepEqual(s.state.live, ["mara"], "it is she who is talking");
    g.say("Mara", "Well?");
    await run(s, 0.2);
    assert.deepEqual(s.state.live, ["mara"]);
    assert.equal(g.sound.sources.at(-1)!.stopped, false);
  });
  it("stay at the foot of the screen until the line is over, and go back over their heads with the next", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] }), shown = new Set<string>();
    g.seen = false;
    while (!captions.snapshot().length) await run(s, 0.1);
    g.seen = true;
    await run(s, 0.5);
    assert.equal(captions.snapshot().length, 1, "it does not jump about while you read it");
    await run(s, 25, () => { for (const c of captions.snapshot()) shown.add(c.text); });
    assert.deepEqual([...shown], ["One."]);
  });
  for (const [why, stop] of [["you speak to one of them", (g: Game) => g.say("Mara", "Well?")], ["something attacks", (g: Game) => (g.calm = false)], ["you leave for another land", (g: Game) => (g.zone = "mire")]] as const)
    it(`stop when ${why}`, async () => {
      const g = new Game(), s = start(g, { scenes: [CHAT] });
      while (s.state.banter.line < 1) await run(s, 0.1);
      stop(g);
      await run(s, 0.3);
      assert.equal(s.state.banter.on, "rest");
      assert.deepEqual([g.mara.chat, g.corrin.chat], [null, null], "neither is left standing there");
      assert.ok(g.sound.sources[1]?.stopped ?? true);
    });
  it("follow a friend's: the same scene, answered once", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] });
    s.cue("chat", 0);
    await run(s, 9);
    assert.deepEqual([g.sound.played.length, g.told], [3, ["chat"]]);
  });
  it("walk to each other the way the game says, from where they are, and stand where it ends", async () => {
    const g = new Game(), s = start(g, { scenes: [CHAT] }), asked: unknown[] = [];
    Object.assign(g.corrin, { x: 9, z: 0 });
    g.way = (from, to) => { asked.push([from.x, to.x]); return to.x === 2 ? [{ x: 9, z: 4 }, { x: 2.5, z: 0 }] : [to]; };
    while (s.state.banter.on === "rest") await run(s, 0.1);
    assert.deepEqual(asked, [[0, 0], [9, 2]]);
    assert.deepEqual([g.corrin.chat!.x, g.corrin.chat!.z], [9, 4], "the first corner");
    Object.assign(g.corrin, { x: 9, z: 3.8 });
    await run(s, 0.1);
    assert.deepEqual([g.corrin.chat!.x, g.corrin.chat!.z], [2.5, 0], "and then the next");
  });
});

it("puts a word to a sound the eye may miss as it begins, muted or not, for whoever asked for that", async () => {
  const g = new Game(), s = start(g), texts = () => captions.snapshot().map((c) => c.text);
  g.muted = true;
  g.audio.tells!("growl");
  assert.deepEqual(texts(), [], "not unless it was asked for");
  captions.change({ show: "all" });
  try {
    await run(s, 11);
    g.audio.tells!("growl");
    assert.deepEqual(texts(), ["A growl, close by"]);
    captions.wipe();
    // it goes on for longer than it would be quiet: still the same growling
    await run(s, 15, () => g.audio.tells!("growl"));
    assert.deepEqual(texts(), []);
    g.audio.tells!("draw");
    assert.deepEqual(texts(), ["A bowstring, drawn back"]);
    await run(s, 11);
    g.audio.tells!("growl");
    assert.deepEqual(texts(), ["A growl, close by"], "the last sound is the one that is read");
  } finally {
    captions.change({ show: "speech" });
  }
  s.end();
  assert.equal(g.audio.tells, null);
});

it("ends with the character: voices stop, captions go, and a late clip is not played", async () => {
  const g = new Game(), s = start(g);
  g.say("Mara", "Well?");
  s.tick(0.1);
  s.end();
  await settle();
  await settle();
  assert.equal(g.sound.sources.filter((q) => !q.stopped).length, 0);
  assert.equal(g.mara.quiet, false);
});

it("the sliders move speech alone, and only when they are moved", () => {
  const s = new Sound(), d = desk(s), sp = new Speaker(d);
  let sent = 0;
  const buses = (sp as unknown as { bus: Record<string, { gain: { value: number; setTargetAtTime: (v: number) => void } }> }).bus;
  for (const b of Object.values(buses)) { const real = b.gain.setTargetAtTime; b.gain.setTargetAtTime = function (v) { sent++; real.call(this, v); }; }
  sp.volumes({ voice: 0.5, boss: 1 });
  sp.volumes({ voice: 0.5, boss: 1 });
  assert.deepEqual([buses.voice.gain.value, buses.boss.gain.value, sent], [0.5, 1, 0]);
  sp.volumes({ voice: 0, boss: 1 });
  assert.deepEqual([buses.voice.gain.value, sent], [0, 1]);
  assert.deepEqual([d.amb.gain.value, d.mus.gain.value, d.rec.gain.value], [1, 1, 1]);
});
