/**
 * Builds native-godot/audio/ from the web game: the recordings as Ogg Vorbis, every synthesised cue and theme
 * rendered from the web game's own sound code, and audio/data/audio.json, which scripts/audio/sound.gd reads.
 *
 *   node native-godot/tools/audio/build.mjs [convert|render|themes|manifest|own ...]   (no stage: all of them)
 *
 * Needs ffmpeg with libvorbis, curl, unzip and the web game's node_modules (esbuild, playwright). Set
 * VEYR_NODE_MODULES when they are not in web/node_modules, VEYR_CHROMIUM for another Chromium binary,
 * VEYR_AUDIO_WORK for the scratch folder, and
 * VEYR_BUDGET=seconds to stop early: what is done is skipped next time (--force redoes it).
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { BELLS, CUES, LULLABY, METHOD_CUES, NOISE_LOOPS, RIVER, SILENT_METHODS } from "./cues.mjs";
import * as free from "./free.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, "../../..");
const WEB = join(REPO, "web");
const OUT = join(HERE, "../../audio");
const WORK = process.env.VEYR_AUDIO_WORK ?? join(tmpdir(), "veyr-audio");
const MODULES = process.env.VEYR_NODE_MODULES ?? join(WEB, "node_modules");
const require = createRequire(join(MODULES, "/"));
const esbuild = require("esbuild");

const argv = process.argv.slice(2);
const FORCE = argv.includes("--force");
const stages = argv.filter((a) => !a.startsWith("--"));
const STAGES = stages.length ? stages : ["convert", "render", "themes", "manifest", "own"];
const started = Date.now();
const BUDGET = Number(process.env.VEYR_BUDGET ?? 0) * 1000;
let cut = false;
const late = () => (BUDGET && Date.now() - started > BUDGET ? (cut = true) : false);

mkdirSync(join(WORK, "done"), { recursive: true });
/** What a finished job found out (levels, gains), kept beside the scratch files so a rerun can skip it. */
const sidecar = (id) => join(WORK, "done", `${id.replaceAll("/", "__")}.json`);
const done = (id) => !FORCE && existsSync(sidecar(id)) && JSON.parse(readFileSync(sidecar(id), "utf8")).files?.every((f) => existsSync(join(OUT, f)));
const record = (id, data) => writeFileSync(sidecar(id), JSON.stringify(data));
const read = (id) => JSON.parse(readFileSync(sidecar(id), "utf8"));

const ffmpeg = (args, input) => execFileSync("ffmpeg", ["-v", "error", "-y", ...args], { input, maxBuffer: 1 << 28 });
function out(file) {
	const path = join(OUT, file);
	mkdirSync(dirname(path), { recursive: true });
	return path;
}
/** A fixed serial and no tags, so that the same sound gives the same bytes and git sees no false change. */
const vorbis = (q) => ["-c:a", "libvorbis", "-q:a", String(q), "-ar", "48000", "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact"];
const encodePcm = (file, pcm, channels, q) =>
	ffmpeg(["-f", "s16le", "-ar", "48000", "-ac", String(channels), "-i", "pipe:0", ...vorbis(q), out(file)], Buffer.from(pcm, "base64"));

async function bundled(source, platform) {
	const r = await esbuild.build({ stdin: { contents: source, resolveDir: HERE, loader: "ts" }, bundle: true, write: false, platform, format: platform === "node" ? "esm" : "iife", logLevel: "error", nodePaths: [MODULES] });
	return r.outputFiles[0].text;
}

/** The web game's own tables, read from its modules. */
async function webData() {
	const code = await bundled(
		`export { SFX, LOOPS, level } from "../../../web/src/audio/samples.ts";
		 export { TRACKS, CUES as MUSIC_CUES, WORLD_MODES } from "../../../web/src/audio/manifest.ts";
		 export { natureVoice, NATURE_IDS, FAR_MIN, FAR_MAX, gatherVoice } from "../../../web/src/audio/audio02/engineBridge.ts";
		 export { ZONES } from "../../../web/src/game/data/zones.ts";
		 export { REST } from "../../../web/src/game/engine/riversound.ts";`,
		"node",
	);
	const file = join(WORK, "webdata.mjs");
	writeFileSync(file, code);
	return import(`${file}?${Date.now()}`);
}

// ---------------------------------------------------------------- recordings

/** The web matches takes by the loudest 50 ms of each, measured as decoded. */
function levelOf(web, from) {
	const raw = ffmpeg(["-i", from, "-f", "f32le", "-ac", "2", "-ar", "48000", "pipe:1"]);
	const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
	const ch = [0, 1].map((c) => Float32Array.from({ length: all.length / 2 }, (_, i) => all[i * 2 + c]));
	return web.level({ numberOfChannels: 2, sampleRate: 48000, length: ch[0].length, getChannelData: (c) => ch[c] });
}
const middle = (levels) => Math.exp(levels.reduce((a, v) => a + Math.log(Math.max(v, 1e-6)), 0) / levels.length);
const channels = (path) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=channels", "-of", "csv=p=0", path], { encoding: "utf8" }));

/**
 * The gain of each take of a set, and of all of them when they are played with no place (`flat`). The web game plays its
 * two channels as they are; ours is one, which a panner makes 3 dB quieter on each side in the middle, and is as loud there
 * as the web's. With no place nothing takes those 3 dB, so `flat` does.
 */
function played(web, set) {
	const from = Array.from({ length: web.SFX[set] }, (_, i) => join(WEB, `public/audio/sfx/${set}_${i + 1}.opus`));
	const ours = from.map((_, i) => out(`sfx/${set}_${i + 1}.ogg`));
	const levels = from.map((f) => levelOf(web, f)), mean = middle(levels);
	const trim = (v) => (levels.length < 2 || !(v > 0) ? 1 : Math.max(0.5, Math.min(2, mean / v)));
	return {
		held: mean,
		gains: levels.map((v, i) => +((trim(v) * v) / levelOf(web, ours[i])).toFixed(4)),
		flat: channels(from[0]) > channels(ours[0]) ? Math.SQRT1_2 : 1,
	};
}

async function convert(web) {
	const src = join(WEB, "public/audio");
	for (const [id, takes] of Object.entries(web.SFX)) {
		if (!takes || done(`sfx/${id}`) || late()) continue;
		const files = [];
		for (let n = 1; n <= takes; n++) {
			const from = join(src, `sfx/${id}_${n}.opus`);
			const file = `sfx/${id}_${n}.ogg`;
			// thunder is a sky, not a place: it keeps its width
			ffmpeg(["-i", from, ...(id === "thunder" ? [] : ["-ac", "1"]), ...vorbis(id === "thunder" ? 3 : 4), out(file)]);
			files.push(file);
		}
		record(`sfx/${id}`, { files, gains: played(web, id).gains });
	}
	for (const id of web.LOOPS) {
		// the forest bed goes through the web's birdsong chain first (render stage)
		if (id === "amb_forest" || done(`amb/${id}`) || late()) continue;
		const file = `amb/${id}.ogg`;
		ffmpeg(["-i", join(src, `amb/${id}.opus`), ...vorbis(3), out(file)]);
		record(`amb/${id}`, { files: [file], gains: [1] });
	}
	for (const [id, t] of Object.entries(web.TRACKS)) {
		if (done(`music/${id}`) || late()) continue;
		const from = join(WEB, "public", t.files.find((f) => f.src.endsWith(".opus")).src);
		const file = `music/${from.split("/").pop().replace(".opus", ".ogg")}`;
		ffmpeg(["-i", from, ...vorbis(2), out(file)]);
		record(`music/${id}`, { files: [file], gains: [1] });
	}
}

// ---------------------------------------------------------------- rendering in the browser

async function browser() {
	const { chromium } = require("playwright");
	// a machine whose browsers were installed for another playwright: point VEYR_CHROMIUM at one of them
	const b = await chromium.launch({ executablePath: process.env.VEYR_CHROMIUM, args: ["--autoplay-policy=no-user-gesture-required"] });
	const page = await b.newPage();
	page.on("pageerror", (e) => console.error("page:", e.message));
	await page.setContent("<!doctype html><title>sound build</title>");
	const code = await bundled(`import "./page.ts";`, "browser");
	await page.addScriptTag({ content: code });
	await page.waitForFunction(() => !!window.R);
	return { page, close: () => b.close() };
}

const seedOf = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 100000;

/** Writes what one render gave; null when the web code made no sound of its own there. */
function save(file, audio, q = 4) {
	if (!audio) return null;
	encodePcm(file, audio.pcm, audio.channels, q);
	return { file, gain: audio.gain };
}

async function render(web) {
	const b = await browser();
	const run = (fn, ...args) => b.page.evaluate(([f, a]) => window.R[f](...a), [fn, args]);
	for (const c of CUES) {
		if (late()) break;
		if (c.nature) continue;
		const id = `cue/${c.id}`;
		if (done(id)) continue;
		const layers = { files: [], gains: [], recorded: [] };
		const keep = (r) => r && (layers.files.push(r.file), layers.gains.push(r.gain));
		if (c.call || c.run || c.takes || c.river) {
			// three takes where chance changes the sound, one where it cannot
			const first = await run("cue", c.id, 0, seedOf(c.id));
			layers.recorded = first.recorded;
			let takes = c.takes ? c.takes.length : 1;
			if (!c.takes && first.audio) {
				const again = await run("cue", c.id, 0, seedOf(c.id) + 5);
				if (again.audio.pcm !== first.audio.pcm) takes = 3;
			}
			for (let k = 0; k < takes; k++) {
				const r = k === 0 ? first : await run("cue", c.id, k, seedOf(c.id));
				keep(save(`synth/${c.id}${takes > 1 ? `_${k + 1}` : ""}.ogg`, r.audio));
			}
		} else if (c.tub) {
			const r = await run("tub", c.tub, seedOf(c.id));
			keep(save(`synth/${c.id}.ogg`, r.audio));
		} else if (c.far) {
			for (let k = 0; k < 3; k++) keep(save(`synth/${c.id}_${k + 1}.ogg`, (await run("far", c.far, seedOf(c.id) + k * 17)).audio));
		} else if (c.box) {
			keep(save(`synth/${c.id}.ogg`, (await run("box", c.box, seedOf(c.id))).audio, 3));
		}
		if (!layers.files.length && !layers.recorded.length) throw new Error(`${c.id}: the web code made no sound`);
		record(id, layers);
		process.stdout.write(`${c.id} `);
	}
	for (const name of Object.keys(NOISE_LOOPS)) {
		if (done(`amb/${name}`) || late()) continue;
		const r = save(`amb/${name}.ogg`, (await run("noise", name)).audio, 3);
		record(`amb/${name}`, { files: [r.file], gains: [r.gain] });
	}
	if (!done("amb/fire") && !late()) {
		const r = save("amb/fire.ogg", (await run("fire")).audio, 3);
		record("amb/fire", { files: [r.file], gains: [r.gain] });
	}
	if (!done("amb/amb_forest") && !late()) {
		const src = readFileSync(join(WEB, "public/audio/amb/amb_forest.opus")).toString("base64");
		const r = save("amb/amb_forest.ogg", (await run("forest", src)).audio, 3);
		record("amb/amb_forest", { files: [r.file], gains: [r.gain] });
	}
	if (!done("makeup")) record("makeup", { files: [], value: await run("makeup") });
	await b.close();
}

async function themes() {
	let b = await browser();
	const info = await b.page.evaluate(() => window.R.themeInfo());
	record("themeinfo", { files: [], info });
	for (const [id, t] of Object.entries(info)) {
		for (const stem of t.fight ? ["base", "fight"] : ["base"]) {
			const key = `theme/${id}_${stem}`;
			if (done(key) || late()) continue;
			const r = await b.page.evaluate(([i, s, seed]) => window.R.theme(i, s, seed), [id, stem, seedOf(id)]);
			const saved = save(`themes/${id}_${stem}.ogg`, r.audio, stem === "base" ? 1 : 0);
			record(key, { files: saved ? [saved.file] : [], gains: saved ? [saved.gain] : [] });
			process.stdout.write(`${id}:${stem} `);
			// a long render leaves a lot behind: start the next in a clean browser
			await b.close();
			b = await browser();
		}
	}
	await b.close();
}

// ---------------------------------------------------------------- the manifest

function sources(dir, found = []) {
	for (const e of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, e.name);
		if (e.isDirectory()) sources(path, found);
		else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) found.push(path);
	}
	return found;
}

/** Every line of web code that writes a sound out by hand; engine files are the cues themselves. */
function inlineCalls() {
	const skip = new Set(["game/engine/audio.ts", "game/engine/music.ts", "game/engine/riversound.ts", "game/world/seam-sound.ts"]);
	const found = [];
	for (const path of sources(join(WEB, "src"))) {
		const file = relative(join(WEB, "src/game"), path);
		if (skip.has(`game/${file}`) || file.startsWith("..")) continue;
		for (const line of readFileSync(path, "utf8").split("\n")) if (/\.(tone|hiss|bell)\(/.test(line)) found.push([file, line.trim()]);
	}
	return found;
}

function coverage() {
	const engine = readFileSync(join(WEB, "src/game/engine/audio.ts"), "utf8");
	const body = engine.slice(engine.indexOf("export class Audio"));
	const methods = [...body.matchAll(/^  (?:async )?(?:get )?([a-zA-Z]\w*)(?:<[^>]*>)?\(/gm)].map((m) => m[1]).filter((m) => m !== "constructor");
	const privates = new Set([...body.matchAll(/^  private (?:get |readonly )?([a-zA-Z]\w*)/gm)].map((m) => m[1]));
	const map = {};
	for (const name of methods) {
		if (privates.has(name) || SILENT_METHODS.includes(name)) continue;
		const cues = METHOD_CUES[name] ?? CUES.filter((c) => c.call?.[0] === name).map((c) => c.id);
		if (!cues.length && !(name in METHOD_CUES)) throw new Error(`engine/audio.ts has ${name}() and no cue covers it`);
		map[name] = cues;
	}
	const inline = [];
	for (const [file, line] of inlineCalls()) {
		// a bell is covered by the rendered pitch; other hand-written calls by the cue that names the line
		const cues = CUES.filter((c) => c.src?.some(([f, text]) => f === file && line.includes(text))).map((c) => c.id);
		if (/\.bell\(/.test(line)) cues.push("bell");
		if (!cues.length) throw new Error(`${file}: a hand-written sound no cue covers: ${line}`);
		inline.push([file, line]);
	}
	for (const c of CUES) for (const [file, text] of c.src ?? []) if (!inline.some(([f, l]) => f === file && l.includes(text))) throw new Error(`${c.id}: ${file} no longer has ${text}`);
	return { methods: map, silent: SILENT_METHODS, inline, bells: BELLS, river: RIVER };
}

async function manifest(web) {
	const set = (id) => {
		const s = read(id);
		return s.files.map((f, i) => [f, s.gains[i]]);
	};
	const cues = {};
	for (const c of CUES) {
		const layers = [];
		if (c.nature) {
			const v = web.natureVoice(c.nature);
			layers.push({ files: set(`sfx/${c.nature}`), gain: v.vol, rate: 1, spread: v.spread });
		} else {
			const s = read(`cue/${c.id}`);
			for (const r of s.recorded ?? []) layers.push({ files: set(`sfx/${r.set}`), gain: r.gain, rate: r.rate, spread: r.spread });
			if (s.files.length) layers.push({ files: s.files.map((f, i) => [f, s.gains[i]]), gain: 1, rate: 1, spread: 0 });
		}
		cues[c.id] = { bus: c.bus, pri: c.pri, limit: c.limit, positional: c.positional ?? true, layers };
		if (c.river) cues[c.id].rest = web.REST[c.river];
	}
	const info = read("themeinfo").info;
	const themes = {};
	for (const [id, t] of Object.entries(info)) {
		themes[id] = { base: set(`theme/${id}_base`)[0], fight: t.fight ? (set(`theme/${id}_fight`)[0] ?? null) : null, vol: t.vol, bars: t.bars, seconds: +t.seconds.toFixed(3) };
	}
	const tracks = {};
	for (const [id, t] of Object.entries(web.TRACKS)) tracks[id] = { file: set(`music/${id}`)[0][0], title: t.title, gain: t.gain, duration: t.durationSec, outro_fade: t.outroFadeSec };
	const beds = {};
	for (const id of [...web.LOOPS, ...Object.keys(NOISE_LOOPS), "fire"]) beds[id] = set(`amb/${id}`)[0];
	const zones = {};
	for (const [id, z] of Object.entries(web.ZONES)) zones[id] = { indoor: !!z.indoor, music: z.music };
	const nature = {};
	for (const id of web.NATURE_IDS) nature[id] = web.natureVoice(id);
	const data = {
		made_by: "native-godot/tools/audio/build.mjs",
		makeup: +read("makeup").value.toFixed(4),
		cues,
		music: { tracks, cues: web.MUSIC_CUES, world_modes: [...web.WORLD_MODES], themes },
		beds,
		zones,
		nature: { voices: nature, far_min: web.FAR_MIN, far_max: web.FAR_MAX },
		lullaby: LULLABY,
		coverage: coverage(),
	};
	writeFileSync(out("data/audio.json"), JSON.stringify(data, null, 1) + "\n");
	let bytes = 0;
	const walk = (d) => readdirSync(d, { withFileTypes: true }).forEach((e) => (e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".ogg") && (bytes += statSync(join(d, e.name)).size)));
	walk(OUT);
	console.log(`\nmanifest: ${Object.keys(cues).length} cues, ${Object.keys(themes).length} themes, ${Object.keys(tracks).length} tracks, ${(bytes / 1048576).toFixed(1)} MB of ogg`);
}

/** How loud a long sound is to the ear, in LUFS. */
function loudness(path) {
	const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" });
	return Number([...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].pop()[1]);
}

/**
 * What a package plays where a recording is held back (its licence waits for the owner). A set with no take in
 * AUDIO_ASSET_CREDITS.md can go missing whole; each cue that asks for one gets `own` layers beside its usual ones: the same
 * cue with a free recording at the same loudness (free.mjs), or, where none comes nearer, the web's synthesised answer to a
 * take that is not there. `own_beds` does the same for the loops. Sets how loud every recording plays, too. Works on the
 * manifest as it is.
 */
async function own(web) {
	const data = JSON.parse(readFileSync(out("data/audio.json"), "utf8"));
	const kept = new Set([...readFileSync(join(REPO, "AUDIO_ASSET_CREDITS.md"), "utf8").matchAll(/^\| `audio\/(sfx\/\w+)` \(\.opus/gm)].map((m) => `${m[1]}.ogg`));
	const recorded = (l) => l.files.length && l.files[0][0].startsWith("sfx/");
	const setOf = (l) => l.files[0][0].slice(4).replace(/_\d+\.ogg$/, "");
	const lost = (l) => recorded(l) && !l.files.some(([f]) => kept.has(f));
	const absent = [...new Set(Object.values(data.cues).flatMap((c) => c.layers.filter(lost).map(setOf)))];
	const sets = {};
	for (const l of Object.values(data.cues).flatMap((c) => c.layers.filter(recorded))) {
		const { gains, flat } = (sets[setOf(l)] ??= played(web, setOf(l)));
		l.files = l.files.map(([f], i) => [f, gains[i]]);
		if (flat < 1) l.flat = +flat.toFixed(4);
	}
	const stand = {};
	for (const [set, takes] of Object.entries(free.TAKES)) {
		const { held, flat } = sets[set];
		stand[set] = takes.map((parts, i) => {
			const x = free.take(WORK, parts, web, held), file = `free/${set}_${i + 1}.ogg`;
			encodePcm(file, free.pcm(x).toString("base64"), 1, 4);
			return [file, +(held / flat / free.loudest(x, web)).toFixed(5)];
		});
	}
	data.own_beds = {};
	for (const [id, of] of Object.entries(free.BEDS)) {
		const [held, gain] = data.beds[id], file = `free/${id}.ogg`;
		encodePcm(file, free.pcm(free.bed(WORK, of)).toString("base64"), 2, 3);
		data.own_beds[id] = [file, +(gain * 10 ** ((loudness(join(OUT, held)) - loudness(join(OUT, file))) / 20)).toFixed(5)];
	}
	let b;
	const run = async (fn, ...args) => (b ??= await browser()).page.evaluate(([f, a]) => window.R[f](...a), [fn, args]);
	for (const [id, c] of Object.entries(data.cues)) {
		const before = c.own?.at(-1).files ?? [];
		delete c.own;
		if (!c.layers.some(lost)) continue;
		if (c.layers.filter(lost).every((l) => stand[setOf(l)])) {
			c.own = c.layers.map((l) => (lost(l) ? { ...l, files: stand[setOf(l)] } : l));
			continue;
		}
		const files = !FORCE && before.length && before.every(([f]) => f.startsWith(`synth/${id}_own_`) && existsSync(join(OUT, f))) ? before : [];
		for (let k = files.length; k < 3; k++) {
			const r = await run("cue", id, k, seedOf(id), absent);
			const saved = save(`synth/${id}_own_${k + 1}.ogg`, r.audio);
			if (!saved) throw new Error(`${id}: silent without ${absent}`);
			files.push([saved.file, saved.gain]);
		}
		c.own = [...c.layers.filter((l) => recorded(l) && !lost(l)), { files, gain: 1, rate: 1, spread: 0 }];
		process.stdout.write(`${id} `);
	}
	for (const name of Object.keys(NOISE_LOOPS)) {
		if (data.beds[name]) continue;
		const r = save(`amb/${name}.ogg`, (await run("noise", name)).audio, 3);
		data.beds[name] = [r.file, r.gain];
	}
	await b?.close();
	writeFileSync(out("data/audio.json"), JSON.stringify(data, null, 1) + "\n");
	const named = new Set(Object.values(data.cues).flatMap((c) => (c.own ?? []).flatMap((l) => l.files.map(([f]) => f))));
	for (const f of readdirSync(join(OUT, "synth"))) if (/_own_\d\.ogg$/.test(f) && !named.has(`synth/${f}`)) for (const e of ["", ".import"]) rmSync(join(OUT, "synth", f + e), { force: true });
	const page = readFileSync(join(OUT, "CREDITS.md"), "utf8"), head = "| File | Made of | Licence |\n| --- | --- | --- |\n";
	if (!page.includes(head)) throw new Error(`audio/CREDITS.md has no table that begins\n${head}`);
	writeFileSync(join(OUT, "CREDITS.md"), page.slice(0, page.indexOf(head) + head.length) + free.credits().join("\n") + "\n");
}

const web = await webData();
if (STAGES.includes("convert")) await convert(web);
if (STAGES.includes("render")) await render(web);
if (STAGES.includes("themes")) await themes();
if (cut) console.log("\nstopped at VEYR_BUDGET: run again to finish");
else {
	if (STAGES.includes("manifest")) await manifest(web);
	if (STAGES.includes("own")) await own(web);
}
