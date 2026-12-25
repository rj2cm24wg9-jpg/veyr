/**
 * VOICE-01: everything anybody says out loud, and the people who talk among themselves (banter.ts). It watches the game
 * and is told almost nothing: the words in the talk panel, a greeting over somebody's head, a boss's line, each is
 * looked up by its speaker and its words (pack.ts) and played from where they stand. A line with no recording is simply
 * read. A chunk of its own, fetched once you are in the world, so none of it weighs on the first screen.
 */
import { FOLK } from "../game/data/folk/index.ts";
import { npcMoveSpeed } from "../game/play/npc-movement.ts";
import { holds, repliesOf, type DialogueCtx, type Graph } from "../game/systems/dialogue/dialogue.ts";
import type { Voice } from "../audio/audio02/spatialAudio.ts";
import type { Vec3 } from "../audio/audio02/types.ts";
import { Banter, type Body, type Scene, type Spot, type Stage } from "./banter.ts";
import { captions, readingSeconds } from "./captions.ts";
import { Clips } from "./clips.ts";
import { CROWD_VOICES } from "./crowd.ts";
import { Index, type Clip, type Pack } from "./pack.ts";
import { PACK } from "./pack.gen.ts";
import { SCENES } from "./scenes/index.ts";
import { SOUNDS, type Telling } from "./sounds.ts";
import { Speaker, type Channel, type Desk, type Lean } from "./speaker.ts";

/** One of the named people, as far as speech needs to know them (play/npcs.ts). */
export interface Person extends Vec3 {
  readonly def: { id: string; name: string; stops: readonly Spot[]; night?: Spot | "stay"; speed?: number };
  readonly zone: string;
  readonly indoors: boolean;
  readonly talkT: number;
  /** what they are calling out to you, or "" */
  readonly hail: string;
  /** what they would call out next */
  readonly nextHail: string;
  /** somebody to talk to, and where: `to` once they stand and face them, `say` while it is their turn */
  chat: { x: number; z: number; to: Spot | null; say: string } | null;
  /** done speaking, and listening to you */
  quiet: boolean;
  /** call something out, for as long as it takes to say */
  call(text: string, seconds: number): void;
}

/** What speech sees of the game. All of it is read afresh, none of it is kept. */
export interface Host {
  readonly audio: { readonly speech: Desk | null; readonly muted: boolean; readonly volume: Readonly<Record<Channel | "master", number>>; tells: ((what: Telling) => void) | null };
  readonly me: Spot;
  readonly people: readonly Person[];
  readonly zone: string;
  readonly mode: string;
  readonly night: boolean;
  /** nothing has struck at you for a while */
  readonly calm: boolean;
  /** the talk panel: whose words are up, what they will say next, and the conversation it belongs to */
  readonly talk: { name: string } | null;
  readonly queue: readonly string[];
  readonly dlg: { g: Graph; node: string } | null;
  ctx(): DialogueCtx;
  boss(): (Vec3 & { readonly def: { id: string } }) | null;
  /** everyone in the crowd greeting you just now */
  crowd(each: (id: string, x: number, y: number, z: number, text: string) => void): void;
  /** can their words be read over their head? */
  plate(id: string): boolean;
  /** scenes this character has overheard, and one more of them */
  readonly heard: readonly string[];
  hear(scene: string): void;
  /** the way on foot from one place to another, corner by corner, as near as anybody can stand to it; null when there is none */
  way(from: Spot, to: Spot): readonly Spot[] | null;
  /** a scene starts here, and its people need this many seconds to come together: the others in this world may follow it too */
  tell(scene: string, need: number): void;
}

/** A boss line comes with its words alone: whoever is fought here is asked first, then the rest. */
const BOSSES = ["cookie", "bram", "boe", "finlay", "grave_king", "stevie", "narrator"];
/** how late a recording may arrive and still be worth playing: an answer, a line among others (the next one would run into it), a greeting in passing */
const LATE = { talk: 1.5, near: 0.3, bark: 0.8, boss: 1.2 };
/** a request that has gone quiet is given up after this many ms: a few of them would hold up every other */
const PATIENCE = 10_000;
/** farewells: how often, and how long before the same person has another */
const BYE_ODDS = 0.35, BYE_REST = 180, BYE_NEAR = 9;
/** how long somebody's words may be out of sight before they are put at the foot of the screen */
const UNSEEN = 0.35;

/** the words really in the talk panel: some are changed on their way there (ui/CapTalk.tsx), and the voice says what is read */
const onScreen = () => document.querySelector(".vm-talk p[aria-label]")?.getAttribute("aria-label") ?? "";

/** A boss nobody has recorded yet is read out by the device, where it has a voice, as he was before there were recordings. */
function readOut(text: string, volume: number): void {
  if (!(volume > 0)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.pitch = 0.55;
    u.rate = 0.92;
    u.volume = volume;
    speechSynthesis.speak(u);
  } catch {
    // no voice on this device: the words are on the screen
  }
}

interface Kit {
  desk: Desk;
  speaker: Speaker;
  clips: Clips;
}
/** kept from one character to the next, for as long as the engine's sound is the same */
let shared: Kit | null = null;
function kitFor(desk: Desk): Kit {
  if (shared?.desk === desk) return shared;
  const probe = document.createElement("audio");
  const exts = ["m4a"];
  if (probe.canPlayType('audio/ogg; codecs="opus"')) exts.unshift("opus");
  const decode = (d: ArrayBuffer) => new Promise<AudioBuffer>((ok, bad) => void desk.ctx.decodeAudioData(d, ok, bad)?.catch?.(() => {}));
  return (shared = { desk, speaker: new Speaker(desk), clips: new Clips({ fetch: (u) => fetch(u, { signal: AbortSignal.timeout?.(PATIENCE) }), decode, now: () => performance.now() }, exts) });
}

export class Speech {
  private readonly host: Host;
  private readonly index: Index;
  private readonly shown: () => string;
  private readonly rand: () => number;
  private readonly banter: Banter;
  private readonly stage: Stage;
  private t = 0;
  private over = false;
  /** everyone whose voice is in the air, and where it comes from */
  private readonly live = new Map<string, { voice: Voice; from: Vec3; up: number }>();
  private readonly until: Record<Exclude<Lean, "none">, number> = { boss: 0, talk: 0, near: 0 };

  private words = "";
  private partner: Person | null = null;
  private gesture = 0;
  private readonly byes = new Map<string, { n: number; rest: number }>();
  private bye: { who: Person; text: string; at: number } | null = null;

  private readonly hailed = new WeakMap<Person, string>();
  private readonly crowd = new Map<string, { text: string; tick: number; at: Vec3 }>();
  private ticks = 0;
  private look = 0;

  private line: { who: Person; text: string; until: number; unseen: number; caption: number } | null = null;
  private readonly noises = new Map<Telling, number>();

  constructor(host: Host, o: { pack?: Pack; scenes?: readonly Scene[]; shown?: () => string; rand?: () => number } = {}) {
    this.host = host;
    this.index = new Index(o.pack ?? PACK);
    this.shown = o.shown ?? onScreen;
    this.rand = o.rand ?? Math.random;
    const scenes = o.scenes ?? SCENES;
    this.banter = new Banter(scenes, host.heard, this.rand);
    this.banter.onStart = (id, need) => host.tell(id, need);
    this.banter.onHeard = (id) => host.hear(id);
    this.stage = this.makeStage();
    host.audio.tells = (what) => this.sound(what);
  }

  /** Once a frame, after the ears have moved. */
  tick(dt: number): void {
    const h = this.host;
    this.t += dt;
    this.kit?.speaker.volumes(h.audio.volume);
    // before anybody answers you: it may be one of these you are speaking to
    if (h.mode === "talk" || !h.calm || h.mode === "dead") this.banter.stop(this.stage);
    else if (h.mode === "play") this.banter.update(dt, this.stage, h.ctx());
    this.talk(dt);
    if (h.mode !== "talk") this.barks(dt);
    this.foot(dt);
    for (const [who, l] of this.live) {
      if (l.voice.ended) this.live.delete(who);
      else l.voice.setPosition(mouth(l.from, l.up));
    }
    const u = this.until;
    this.kit?.speaker.under(this.t < u.boss ? "boss" : this.t < u.talk ? "talk" : this.t < u.near ? "near" : "none");
  }

  /** A boss speaks: how long the recording takes, or 0 when there is none to hear. */
  boss(text: string): number {
    const b = this.host.boss(), { muted, volume } = this.host.audio;
    const clip = this.index.findAny(b ? [b.def.id, ...BOSSES] : BOSSES, text);
    if (!clip && !muted) readOut(text, volume.master * volume.boss);
    if (!clip || !this.audible("boss")) return 0;
    this.play("boss", clip.who, clip, b ?? { ...this.host.me, y: 0 }, 2.2, LATE.boss, () => true, "boss");
    return clip.seconds;
  }

  /** Somebody in your party is listening to this one, whose people need this many seconds to come together: hear it too, if you are near enough. */
  cue(scene: string, need: number): void {
    this.banter.cue(scene, need);
  }

  /** Off, for good: another character, or none. */
  end(): void {
    this.over = true;
    this.host.audio.tells = null;
    this.banter.stop(this.stage);
    if (this.partner) this.partner.quiet = false;
    for (const l of this.live.values()) l.voice.stop(0.1);
    this.live.clear();
    globalThis.speechSynthesis?.cancel();
    shared?.clips.forget();
    shared?.speaker.under("none");
    captions.wipe();
  }

  /** for the debug hook and the browser checks */
  get state() {
    const k = this.kit;
    return { lines: this.index.size, words: this.words, live: [...this.live.keys()], banter: this.banter.state, mix: k?.speaker.state ?? null, clips: k ? { ...k.clips.held, ...k.clips.stats } : null };
  }

  // -------------------------------------------------------------------- playing

  /** Sound is on: null before the first tap, and while everything is muted, so nothing is fetched to be thrown away. */
  private get kit(): Kit | null {
    const a = this.host.audio;
    return a.speech && !a.muted ? kitFor(a.speech) : null;
  }

  /** With their slider at nothing it is as if nobody had been recorded: nothing is fetched, and the music stays up. */
  private audible(ch: Channel): boolean {
    const v = this.host.audio.volume;
    return !!this.kit && v.master * v[ch] > 0;
  }

  private clip(voice: string, text: string): Clip | null {
    return this.audible("voice") ? this.index.find(voice, text) : null;
  }

  /**
   * Play it from their mouth, unless it comes too late or is no longer wanted by the time it does. `who` is whose mouth it is, and
   * not whose voice: some villagers share one. Only a voice that is really heard leans on the music.
   */
  private play(ch: Channel, who: string, clip: Clip, from: Vec3, up: number, late: number, wanted: () => boolean, lean?: Exclude<Lean, "none">): void {
    const k = this.kit!, asked = this.t;
    const go = (b: AudioBuffer | null) => {
      if (!b || this.over || this.t - asked > late || !wanted()) return;
      const voice = k.speaker.say(ch, who, b, mouth(from, up));
      if (!voice) return;
      this.live.set(who, { voice, from, up });
      if (lean) this.until[lean] = this.t + clip.seconds;
    };
    const b = k.clips.ready(clip.file);
    if (b) go(b);
    else void k.clips.get(clip.file).then(go);
  }

  private hush(who: string): void {
    this.live.get(who)?.voice.stop(0.08);
    this.live.delete(who);
  }

  private want(who: string, lines: readonly string[]): void {
    this.kit?.clips.want(lines.flatMap((t) => this.clip(who, t)?.file ?? []));
  }

  // -------------------------------------------------------------------- the talk panel

  private talk(dt: number): void {
    const h = this.host, on = h.mode === "talk", words = on ? this.shown() : "";
    if (words !== this.words) {
      this.words = words;
      this.until.talk = 0;
      if (this.partner) this.hush(this.partner.def.id);
      if (words) this.say(words);
    }
    const p = this.partner;
    if (!p) return;
    if (on) p.quiet = (this.gesture -= dt) <= 0;
    else {
      p.quiet = false;
      this.partner = null;
      if (h.mode === "play") this.farewell(p);
    }
  }

  private say(words: string): void {
    const p = this.named(this.host.talk?.name ?? "");
    if (this.partner && this.partner !== p) this.partner.quiet = false;
    this.partner = p;
    this.bye = null;
    this.kit?.clips.forget();
    const clip = p && this.clip(p.def.id, words);
    // the hands go with the words: about as long as they take to say
    this.gesture = clip ? clip.seconds : readingSeconds(words) * 0.75;
    if (!p) return;
    if (clip) this.play("voice", p.def.id, clip, p, 1.5, LATE.talk, () => this.words === words, "talk");
    this.want(p.def.id, this.host.queue.length ? this.host.queue.slice(0, 2) : this.answers());
  }

  /** The first words of wherever each open reply leads. */
  private answers(): string[] {
    const d = this.host.dlg;
    if (!d) return [];
    const x = this.host.ctx();
    return repliesOf(d.g, d.g.nodes[d.node]).flatMap((c) => (c.to && holds(c.if, x) ? d.g.nodes[c.to].lines.slice(0, 1) : []));
  }

  /** The nearest person here of that name (the road has two guards who share one). */
  private named(name: string): Person | null {
    const h = this.host;
    let best: Person | null = null;
    for (const p of h.people) if (p.zone === h.zone && p.def.name === name && (!best || apart(p, h.me) < apart(best, h.me))) best = p;
    return best;
  }

  private farewell(p: Person): void {
    const set = FOLK[p.def.id]?.byes;
    if (!set?.length || this.rand() >= BYE_ODDS) return;
    const had = this.byes.get(p.def.id) ?? { n: Math.floor(this.rand() * set.length), rest: 0 };
    if (this.t < had.rest) return;
    this.byes.set(p.def.id, { n: had.n + 1, rest: this.t + BYE_REST });
    const text = set[had.n % set.length];
    this.bye = { who: p, text, at: this.t + 1.1 };
    this.want(p.def.id, [text]);
  }

  // -------------------------------------------------------------------- greetings

  private barks(dt: number): void {
    const h = this.host, b = this.bye;
    this.ticks++; // of being out and about: whoever was greeting you before a talk still is, after a short one
    if (b && this.t >= b.at) {
      this.bye = null;
      if (h.mode === "play" && !b.who.chat && b.who.talkT <= 0 && apart(b.who, h.me) < BYE_NEAR) b.who.call(b.text, readingSeconds(b.text));
    }
    const ahead = (this.look -= dt) <= 0;
    if (ahead) this.look = 0.5;
    for (const p of h.people) {
      if (p.zone !== h.zone) continue;
      if (p.hail !== (this.hailed.get(p) ?? "")) {
        this.hailed.set(p, p.hail);
        if (p.hail) this.bark(p.def.id, p.def.id, p.hail, p, 1.5);
      }
      // about to come by: have their greeting ready, so it is said as it is read
      if (ahead && !p.indoors && apart(p, h.me) < 12) this.want(p.def.id, [p.nextHail]);
    }
    h.crowd((id, x, y, z, text) => {
      const had = this.crowd.get(id), at = had?.at ?? { x, y, z };
      at.x = x; at.y = y; at.z = z;
      if (had?.text !== text || had.tick < this.ticks - 1) this.bark(id, CROWD_VOICES[id] ?? "", text, at, -0.2);
      if (had) { had.text = text; had.tick = this.ticks; }
      else this.crowd.set(id, { text, tick: this.ticks, at });
    });
  }

  private bark(who: string, voice: string, text: string, from: Vec3, up: number): void {
    const clip = this.clip(voice, text);
    if (clip) this.play("voice", who, clip, from, up, LATE.bark, () => this.host.mode !== "talk");
  }

  // -------------------------------------------------------------------- people talking to each other

  private person(id: string): Person | null {
    const h = this.host;
    return h.people.find((p) => p.def.id === id && p.zone === h.zone) ?? null;
  }

  private makeStage(): Stage {
    const h = this.host, bodies = new Map<string, Body>();
    return {
      get me() { return h.me; },
      body: (id) => {
        const p = this.person(id);
        if (!p) return null;
        let b = bodies.get(id);
        if (!b) bodies.set(id, (b = { x: 0, z: 0, free: false, pace: npcMoveSpeed(p.def, 0, false) }));
        b.x = p.x;
        b.z = p.z;
        b.free = !p.indoors && p.talkT <= 0 && !(h.night && p.def.night && p.def.night !== "stay");
        return b;
      },
      stop: (id, i) => this.person(id)?.def.stops[i] ?? null,
      way: (id, to) => {
        const p = this.person(id);
        return p && h.way(p, to);
      },
      send: (id, at) => {
        const p = this.person(id);
        if (!p) return;
        const c = (p.chat ??= { x: 0, z: 0, to: null, say: "" });
        c.x = at.x;
        c.z = at.z;
      },
      hold: (id, to, say) => {
        const p = this.person(id);
        if (!p) return;
        const c = (p.chat ??= { x: p.x, z: p.z, to: null, say: "" });
        c.to = to;
        c.say = say;
      },
      // in whatever land they are: you may have left it in the middle of their talk
      release: (id) => {
        for (const p of h.people) if (p.def.id === id) p.chat = null;
      },
      speak: (id, text) => {
        const p = this.person(id)!, clip = this.clip(id, text);
        const seconds = clip ? clip.seconds + 0.15 : readingSeconds(text);
        // before it is played: a recording that is ready plays at once, and asks whether this is still the line
        this.drop();
        this.line = { who: p, text, until: this.t + seconds, unseen: 0, caption: 0 };
        if (clip) this.play("voice", id, clip, p, 1.5, LATE.near, () => this.line?.text === text, "near");
        return seconds;
      },
      soon: (lines) => {
        for (const [who, text] of lines) this.want(who, [text]);
      },
      hush: () => {
        const l = this.line;
        if (l) this.hush(l.who.def.id);
        this.until.near = 0;
        this.drop();
      },
    };
  }

  /** A sound that says something the eye may miss: a word for it as it begins, for whoever asked for them. */
  private sound(what: Telling): void {
    const [words, quiet] = SOUNDS[what], last = this.noises.get(what) ?? -Infinity;
    this.noises.set(what, this.t);
    if (this.t - last > quiet) captions.show("sound", "", words, readingSeconds(words), performance.now());
  }

  private drop(): void {
    if (this.line) captions.clear(this.line.caption);
    this.line = null;
  }

  /** Words you can hear and not see over a head go to the foot of the screen, and stay there until they have been said: a line does not jump about. */
  private foot(dt: number): void {
    const l = this.line;
    if (!l) return;
    if (this.host.mode !== "play") {
      // you are in a menu: they stand as they were, and so does what they were saying
      l.until += dt;
      captions.clear(l.caption);
      l.unseen = l.caption = 0;
    } else if (this.t >= l.until) this.drop();
    else if (this.host.plate(l.who.def.id)) l.unseen = 0;
    else if ((l.unseen += dt) > UNSEEN && !l.caption) l.caption = captions.show("near", l.who.def.name, l.text, Math.max(1, l.until - this.t), performance.now());
  }
}

const spot: Vec3 = { x: 0, y: 0, z: 0 };
/** where a voice comes from: read at once by whoever asks, so one object serves */
function mouth(p: Vec3, up: number): Vec3 {
  spot.x = p.x;
  spot.y = p.y + up;
  spot.z = p.z;
  return spot;
}
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
