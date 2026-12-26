/**
 * The browser half of the sound build (build.mjs bundles it and runs it in headless Chromium): it drives the
 * web game's own sound code inside an OfflineAudioContext and hands back what came out.
 */
import { Audio } from "../../../web/src/game/engine/audio";
import { Music, THEMES } from "../../../web/src/game/engine/music";
import { riverCue } from "../../../web/src/game/engine/riversound";
import { tubSound } from "../../../web/src/game/world/seam-sound";
import { CUES, NOISE_LOOPS } from "./cues.mjs";

const SR = 48000;
const RealContext = window.AudioContext;
// nothing here may reach a network: the web engine would otherwise try to fetch its recordings
window.fetch = () => Promise.reject(new Error("offline build"));

function seeded(seed: number) {
	let a = (seed * 2654435761) >>> 0;
	Math.random = () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

type Layer = { set: string; gain: number; rate: number; spread: number };

/** An engine with no mix after it: what a cue puts on its bus, unchanged. The native buses do the mixing. */
function dry(seconds: number, absent: string[] = []) {
	const ctx = new OfflineAudioContext(1, Math.ceil(SR * seconds), SR);
	const engine = new Audio();
	const a = engine as any;
	const bus = ctx.createGain();
	bus.connect(ctx.destination);
	const noise = ctx.createBuffer(1, SR * 4, SR);
	const d = noise.getChannelData(0);
	for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	a.ctx = ctx;
	a.sfx = a.amb = a.mus = a.boxGain = bus;
	a.noise = noise;
	a.enabled = true;
	// no panner: a mono file, placed by the native player
	a.out = (g: AudioNode, dest: AudioNode) => g.connect(dest);
	const recorded: Layer[] = [];
	a.rec1 = (id: string, vol: number, o: { rate?: number; spread?: number } = {}) => {
		if (absent.includes(id)) return false; // the web's own answer to a take that is not there: it synthesises
		recorded.push({ set: id, gain: vol, rate: o.rate ?? 1, spread: o.spread ?? 0.06 });
		return true;
	};
	a.nature = () => false;
	return { ctx, engine, a, bus, recorded };
}

/** The web engine's whole graph (compressor, shelves, room), built by its own unlock(). */
function full(seconds: number) {
	const ctx = new OfflineAudioContext(2, Math.ceil(SR * seconds), SR);
	(window as any).AudioContext = function () {
		return ctx;
	};
	const engine = new Audio();
	engine.unlock();
	(window as any).AudioContext = RealContext;
	const a = engine as any;
	a.master.gain.value = 1;
	return { ctx, engine, a };
}

function peakOf(chs: Float32Array[]) {
	let p = 0;
	for (const c of chs) for (let i = 0; i < c.length; i++) if (Math.abs(c[i]) > p) p = Math.abs(c[i]);
	return p;
}

/** Normalised to -3 dBFS so that quiet cues keep their detail; `gain` puts the web's level back. */
function pack(chs: Float32Array[], trim: boolean) {
	const peak = peakOf(chs);
	if (peak < 1e-5) return null;
	let n = chs[0].length;
	if (trim) {
		const floor = peak * 0.001;
		let end = 0;
		for (const c of chs) for (let i = n - 1; i > end; i--) if (Math.abs(c[i]) > floor) { end = i; break; }
		n = Math.min(n, end + Math.round(SR * 0.02));
	}
	const norm = 0.708 / peak;
	const out = new Int16Array(n * chs.length);
	for (let c = 0; c < chs.length; c++)
		for (let i = 0; i < n; i++) out[i * chs.length + c] = Math.round(chs[c][i] * norm * 32767);
	const bytes = new Uint8Array(out.buffer);
	let s = "";
	for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return { gain: +(1 / norm).toFixed(5), channels: chs.length, frames: n, pcm: btoa(s) };
}

const channels = (b: AudioBuffer) => Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));

async function finish(ctx: OfflineAudioContext, trim = true) {
	return pack(channels(await ctx.startRendering()), trim);
}

/** One take of a cue from CUES: its recorded layers and whatever it synthesises, all the more without the `absent` sets. */
async function cue(id: string, take: number, seed: number, absent: string[] = []) {
	const c = (CUES as any[]).find((x) => x.id === id);
	seeded(seed + take * 101);
	const r = dry(5, absent);
	if (c.call) r.a[c.call[0]](...c.call.slice(1));
	else if (c.takes) c.takes[take](r.engine);
	else if (c.run) c.run(r.engine);
	else if (c.river) riverCue(r.engine as any, c.river);
	return { recorded: r.recorded, audio: await finish(r.ctx) };
}

/** The spoil tub's voices, each struck alone by running the web's tubSound across one sleeper, joint or moment. */
async function tub(kind: string, seed: number) {
	seeded(seed);
	const r = dry(4);
	const steps: { surface: string; vol: number }[] = [];
	const hiss = r.engine.hiss.bind(r.engine);
	const tone = r.engine.tone.bind(r.engine);
	// some moments make a knock of iron and a hiss or a low note together: `only` keeps one of them
	let only = "";
	const t2 = tubSound(
		{
			audio: {
				hiss: (...args: Parameters<typeof hiss>) => (only === "tone" ? undefined : hiss(...args)),
				tone: (...args: Parameters<typeof tone>) => (only === "hiss" ? undefined : tone(...args)),
				step: (surface: string, at: any) => void steps.push({ surface, vol: at.vol }),
			} as any,
			players: () => [{ x: 0, y: -1.6, z: 0 }],
		},
		{ x: 0, y: 0, z: 0 },
	);
	// a sleeper every 0.42 m and a joint every 1.7 m for each axle at 0.42 either side
	const speed = 3, full = 0.5;
	switch (kind) {
		case "rumble": only = "hiss"; t2.roll(0.41, 0.43, speed, full); break;
		case "hum": only = "tone"; t2.roll(0.41, 0.43, speed, full); break;
		case "joint": t2.roll(1.7 - 0.42 - 0.001, 1.7 - 0.42 + 0.001, speed, full); break;
		case "brake": only = "tone"; t2.roll(0.1, 0.1001, 2, 0); t2.roll(0.1001, 0.1002, 0.5, 0); break;
		case "hinge": t2.tip(0.34, 0.36); break;
		case "slide": t2.tip(0.859, 0.861); break;
		case "tip": t2.tip(1.149, 1.151); break;
		case "frame": t2.tip(2.89, 2.91); break;
		case "land": t2.land(1); break;
	}
	return { audio: await finish(r.ctx), steps };
}

/** An owl or a crow, asked for the way the game asks: by the ambience tick finding no recording of one. */
async function far(kind: string, seed: number) {
	seeded(seed);
	const r = full(5);
	const a = r.a;
	a.amb.disconnect();
	a.amb.connect(r.ctx.destination);
	a.amb.gain.value = 1;
	for (const g of [a.windGain, a.waterGain, a.rainGain, a.leafGain, a.moanGain, a.nightGain, a.boxGain, ...Object.values(a.bed as Record<string, GainNode>)]) g.disconnect();
	a.samples = { looping: () => true, has: () => true, take: () => null, play: () => false };
	a.nature = () => false;
	a.out = (g: AudioNode, dest: AudioNode) => g.connect(dest);
	a.soundtrack = null;
	// the far voices wait until the clock passes this, and an offline render starts at nought
	a.farNext = -1;
	const random = Math.random;
	// the owl is the branch taken on a low throw
	if (kind === "owl") Math.random = () => random() * 0.49;
	a.music = null;
	a.tick({ day: kind === "owl" ? 0 : 1, forest: 0, water: 0, box: 0, boxRate: 1, indoor: false, theme: kind === "crow" ? "waste" : "forest", intensity: 0, sky: { rain: 0, wind: 0 } });
	Math.random = random;
	const b = await r.ctx.startRendering();
	const mono = new Float32Array(b.length);
	const l = b.getChannelData(0), rr = b.getChannelData(1);
	for (let i = 0; i < b.length; i++) mono[i] = (l[i] + rr[i]) / 2;
	return { audio: pack([mono], true) };
}

/** A note of the music box through the mix it is heard in: the music bus, its compressor and the castle's room. */
async function box(note: number, seed: number) {
	seeded(seed);
	const r = full(5);
	const a = r.a;
	for (const g of Object.values(a.bed as Record<string, GainNode>)) g.disconnect();
	for (const g of [a.windGain, a.waterGain]) g.disconnect();
	a.mus.gain.value = 0.46;
	a.boxGain.gain.value = 1;
	a.wet.gain.value = 0.38;
	a.boxNote(note);
	return { audio: await finish(r.ctx) };
}

/** A four-second seamless loop of the filtered noise. */
async function noise(name: string) {
	seeded(7);
	const r = dry(8);
	const [type, hz, q] = (NOISE_LOOPS as any)[name];
	Math.random = () => 0;
	r.a.loopNoise(r.bus, type, hz, 1, q);
	const b = await r.ctx.startRendering();
	return { audio: pack([b.getChannelData(0).slice(SR * 4, SR * 8)], false) };
}

/** The forest bed as it is heard: the web darkens and levels its birdsong before the ambience bus. Looped twice so the seam holds. */
async function forest(b64: string) {
	const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
	const probe = new OfflineAudioContext(2, SR, SR);
	const src = await probe.decodeAudioData(bytes.buffer);
	const ctx = new OfflineAudioContext(2, src.length * 2, SR);
	const engine = new Audio() as any;
	engine.ctx = ctx;
	engine.amb = ctx.destination;
	const s = ctx.createBufferSource();
	s.buffer = src;
	s.loop = true;
	s.connect(engine.birdChain());
	s.start();
	const out = await ctx.startRendering();
	const chs = channels(out).map((c) => c.slice(src.length, src.length * 2));
	return { audio: pack(chs, false) };
}

/** What the web's compressor and shelves add to a quiet sound on the effects bus, as a factor. */
async function makeup() {
	seeded(3);
	const r = full(1.5);
	const a = r.a;
	for (const g of [a.windGain, a.waterGain, ...Object.values(a.bed as Record<string, GainNode>)]) g.disconnect();
	a.wet.gain.value = 0;
	a.sfx.gain.value = 1;
	const o = r.ctx.createOscillator();
	o.frequency.value = 1000;
	const g = r.ctx.createGain();
	g.gain.value = 0.05;
	o.connect(g).connect(a.sfx);
	o.start();
	const b = (await r.ctx.startRendering()).getChannelData(0);
	let sum = 0;
	for (let i = SR / 2; i < SR * 1.5; i++) sum += b[i] * b[i];
	return Math.sqrt(sum / SR) / (0.05 / Math.SQRT2);
}

function barsOf(id: string) {
	const d = (THEMES as any)[id];
	const gcd = (x: number, y: number): number => (y ? gcd(y, x % y) : x);
	const lcm = (x: number, y: number) => (x * y) / gcd(x, y);
	let bars = lcm(lcm(d.chords.length, d.toll ? d.toll.every * d.toll.notes.length : 1), 2);
	const least = id === "rite" ? 8 : 16;
	while (bars < least) bars *= 2;
	return bars;
}

const HALL: Record<string, number> = { citadel: 0.5, grave_king: 0.5, kennel: 0.5, boe: 0.5, castle: 0.38, keep: 0.38, finlay: 0.38, cookie: 0.38, rite: 0.38, forest: 0.2 };

function themeInfo() {
	return Object.fromEntries(
		Object.entries(THEMES as any).map(([id, d]: [string, any]) => {
			const layers = [d.pad, d.bass, d.arp, d.mel, ...(d.drums ?? [])];
			return [id, { bars: barsOf(id), seconds: (barsOf(id) * d.steps * 30) / d.bpm, fight: layers.some((x) => x?.fight), drone: !!d.drone, vol: d.vol }];
		}),
	);
}

/**
 * One pass of the game's own scheduler over a theme, stepped from inside the offline render.
 * stem: "base" (no fighting), "fight" (only the layers a fight brings in), "drone" (only the drones).
 */
async function pass(id: string, stem: "base" | "fight" | "drone", seconds: number, steps: number, seed: number) {
	seeded(seed);
	const def = (THEMES as any)[id];
	const kept = structuredClone(def);
	if (stem === "fight") {
		for (const k of ["pad", "bass", "arp", "mel"]) if (def[k] && !def[k].fight) def[k].vol = 0;
		for (const dr of def.drums ?? []) if (!dr.fight) dr.vol = 0;
		delete def.toll;
	}
	const r = full(seconds);
	const a = r.a;
	for (const g of Object.values(a.bed as Record<string, GainNode>)) g.disconnect();
	for (const g of [a.windGain, a.waterGain, a.rainGain, a.leafGain, a.moanGain, a.nightGain, a.boxGain]) g.disconnect();
	a.mus.gain.value = 0.46;
	a.wet.gain.value = HALL[id] ?? 0.14;
	const m = new Music(r.ctx as any, a.mus, a.noise) as any;
	const play = m.playStep.bind(m);
	m.playStep = (p: any, t: number) => {
		if (stem !== "drone" && p.step < steps) play(p, t);
	};
	if (stem !== "drone") m.drone = () => ({ stop() {} });
	const k = stem === "fight" ? 1 : 0;
	m.intensity = k;
	m.tick(id, k, true);
	const g = m.cur.gain.gain;
	g.cancelScheduledValues(0);
	g.value = def.vol;
	g.setValueAtTime(def.vol, 0);
	for (let t = 0.15; t < seconds - 0.05; t += 0.15) {
		void r.ctx.suspend(t).then(() => {
			m.tick(id, k, true);
			void r.ctx.resume();
		});
	}
	const out = await r.ctx.startRendering();
	Object.assign(def, kept);
	return channels(out);
}

/** A seamless loop of one theme stem: the tail of the last bars is laid back over the first. */
async function theme(id: string, stem: "base" | "fight", seed: number) {
	const d = (THEMES as any)[id];
	const bars = barsOf(id), steps = bars * d.steps;
	const L = Math.round(((steps * 30) / d.bpm) * SR);
	const s = Math.round(0.1 * SR), tail = 8 * SR;
	const notes = await pass(id, stem, (s + L + tail) / SR, steps, seed);
	const out = notes.map((c) => {
		const o = c.slice(s, s + L);
		for (let i = 0; i < tail && i < L && s + L + i < c.length; i++) o[i] += c[s + L + i];
		return o;
	});
	// a drone never stops, so it is rendered alone and its end faded into its beginning
	if (stem === "base" && d.drone) {
		const warm = 4 * SR, x = 4 * SR;
		const drone = await pass(id, "drone", (warm + L + x) / SR, 0, seed);
		drone.forEach((c, ch) => {
			for (let i = 0; i < L; i++) {
				const k = i < x ? i / x : 1;
				out[ch][i] += c[warm + i] * Math.sqrt(k) + (i < x ? c[warm + L + i] * Math.sqrt(1 - k) : 0);
			}
		});
	}
	return { audio: pack(out, false), bars };
}

/**
 * New in the native game: the web game has no fire sound. A hearth made of the game's own noise and hiss, so that it
 * belongs to the same mix: a low roar, and crackles of chance length, pitch and weight. A four-second loop.
 */
async function fire() {
	seeded(11);
	const r = dry(8.5);
	const random = Math.random;
	Math.random = () => 0;
	r.a.loopNoise(r.bus, "lowpass", 260, 0.18, 0.7);
	Math.random = random;
	for (let t = 0.05; t < 8.3; t += 0.02 + Math.random() * 0.15)
		r.a.hiss(0.006 + Math.random() * 0.024, 1300 + Math.random() * 3600, 0.03 + Math.random() ** 3 * 0.4, { delay: t, q: 1.5 + Math.random() * 3 });
	const x = (await r.ctx.startRendering()).getChannelData(0);
	const loop = x.slice(SR * 4, SR * 8), fade = SR / 4;
	for (let i = 0; i < fade; i++) loop[i] = loop[i] * (i / fade) + x[SR * 8 + i] * (1 - i / fade);
	return { audio: pack([loop], false) };
}

(window as any).R = { cue, tub, far, box, noise, fire, forest, makeup, theme, themeInfo };
