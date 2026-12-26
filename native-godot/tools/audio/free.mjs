/**
 * Free recordings that play where a package goes without the recorded effect or bed whose licence waits for the owner
 * (build.mjs, stage `own`). Every original is public domain (CC0 1.0), as its publisher's own page says, and is checked
 * against its sum before a part of it is used. A take is one part or a few laid over each other, cut and tuned towards the
 * sound the game has today. Needs ffmpeg, curl and unzip.
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const RATE = 48000;

const bsb = (n, title, sha256) => ({ by: "Joseph Sardin", title, page: `https://bigsoundbank.com/sound-s${n}.html`, url: `https://bigsoundbank.com/UPLOAD/bwf-en/${n}.wav`, sha256 });
const oga = (slug, zip, by, title, sha256) => ({ by, title, page: `https://opengameart.org/content/${slug}`, url: `https://opengameart.org/sites/default/files/${zip}`, sha256 });

export const SOURCES = {
	forest: bsb("0100", "Forest", "32f942fce9840c60f662f653605e81c1eb7a8b9662981cccc1a56c25252587de"),
	cut: bsb("0127", "Sword That Cuts", "998a6d64148ef61314f190cfc2314dbab61edcafa15214b50abaf7528402a3f1"),
	chain: bsb("0619", "Medium chain", "30605ec1806e82d855f6cdcc81fbf54449d4c7e2517d6d758f14f032b82913b4"),
	wind: bsb("0625", "Strong Wind in a Village", "fcfe75fd9eda5b678c84eeec817cadfe8a93d0848374d144bd5187599cb5fce2"),
	grinding: bsb("0683", "Grinding metal gate", "e1228a560ddd15f886d18a1e49b6849d85b698aa4a9c37507fb4fa765e11a12d"),
	stream: bsb("0823", "Small Stream", "4d041c51e98443ddae8a9655f84cb06efc2772299bf062d6571ba12a73696cd0"),
	rain: bsb("1019", "Summer Rain on Terrace", "66ed2534bdde6c399426e568ce8f82c680d7644d19a7fcd4b73cd3fb3a4a07c8"),
	cricket: bsb("1020", "Field cricket", "1a5d7f026c9fbc3bd56d2e4d4e4accfafdc6846db8e4698d896afc02744850f6"),
	whoosh10: bsb("1798", "Whoosh #10", "4fe8240ba612cd613f04a646169198bb3c1458238237d4f4398a47e97c3c9bcb"),
	whoosh9: bsb("1802", "Whoosh #9", "581566e4d9781c54191dbe97eb59c87ff4fe3df96d76c3acda6beefa96166576"),
	cat: bsb("1887", "Growling cat #3", "fa1e27e4470f8308e662921ce0b801f1f2ad2b7ddd9e42aae8241613e1ca4974"),
	zombie6: bsb("2111", "Zombie #6", "6c476be1ea4534bfa9d390dbf8f5de0cc9a551b6837534b2645d7ae61ea5d634"),
	zombie7: bsb("2112", "Zombie #7", "6b593f3f7f2a9c8c39ae5daf780cd762a4108111a2d44f86251f4ea0088607dc"),
	horn1: bsb("2520", "Horn #1", "fc670e07d725180124aea251468fa7499ea80c97f0fd28ad55e953c63bac3351"),
	horn5: bsb("2524", "Horn #5", "aa687e41a870276889c19d27e131e4b2ed02a5a0e3ee66df94a38c71fd38242a"),
	rpg: oga("rpg-sound-pack", "rpg_sound_pack.zip", "artisticdude", "RPG Sound Pack", "f80754a9c04854e30c9da89d0186540ad097309d98b41387b6e83029e2601421"),
	battle: oga("battle-sound-effects", "battle_sound_effects_0.zip", "artisticdude", "Battle Sound Effects", "44e3d26b2378d2eb3a4f28b4c5cbc71908ad13c7389038348dbe9b8cde4f4c05"),
	clash: oga("20-sword-sound-effects-attacks-and-clashes", "sword_clash_-_starninjas_0.zip", "StarNinjas", "20 Sword Sound Effects (Attacks and Clashes)", "f363c80ea1627548d336370750651b0d2d092978148ecfb3642717c2efb54b6b"),
	falling: oga("75-cc0-breaking-falling-hit-sfx", "sfx_breaking_and_falling.zip", "rubberduck", "75 CC0 breaking / falling / hit SFX", "e6ee04d91c5f4d30cfda1260d2c9d1faf96fda36319287215fbd07bcb1a80451"),
	men: oga("5-hit-sounds-dying", "5Hit_Sounds.zip", "TinyWorlds", "5 Hit Sounds + Dying", "fb345dac7eb9d8898a7aa48ac17f5852f9365e151821a74f6e156cfb86bb96fa"),
	kenney: oga("50-rpg-sound-effects", "RPGsounds_Kenney.zip", "Kenney", "50 RPG sound effects", "3ae398ad63e293f9c450bda22d5d81c3af69c74df66fc1400f33c012c0bbc231"),
	rpg80: oga("80-cc0-rpg-sfx", "80-CC0-RPG-SFX_0.zip", "rubberduck", "80 CC0 RPG SFX", "1c2f06ff4e8563b5b8b745b23cf213c1474142a69bb82bd8f5e10d9b3f7a7bbd"),
	apparel: oga("fantasy-weapons-and-apparel-sfx-library", "weapons-apparel.zip", "Jan Schupke", "Fantasy Weapons and Apparel SFX Library", "81cc6317f21b68f8e7f2b23a5a0f5f33c301c39ee41347307eec02201be989e5"),
	hammers: oga("100-cc0-metal-and-wood-sfx", "100-CC0-wood-metal-SFX.zip", "rubberduck", "100 CC0 metal and wood SFX", "be6eba63b03409ac0c77787a956b1503a7c186403d04aef9725c52644a4b7878"),
};

const low = (db, hz = 220) => `lowshelf=g=${db}:f=${hz}`;
const high = (db, hz = 4000) => `highshelf=g=${db}:f=${hz}`;
const quiver = (n, from, o = {}) => ["apparel", { in: `sfx/arrow-grab-from-quiver-${n}.wav`, from, ...o }];
const fell = (name, o = {}) => ["falling", { in: `bfh1_${name}.ogg`, ...o }];
const sword = (n, from, db) => ["clash", { in: `sword_clash.${n}.ogg`, from, db }];
/** A hammer on an anvil, three times: the same smith, never quite the same blow. */
const forge = (order) => order.map((n, i) => ["hammers", { in: `hammer_0${n}.ogg`, at: [0.02, 0.58, 1.14][i], db: [-1.5, -1, 0][i], rate: [1, 1.01, 0.99][i] }]);
/** Two rising notes of a hunting horn, the second one held. */
const call = (of) => [[of, { from: 0.08, len: 0.36, at: 0, db: -2 }], [of, { from: 0.08, len: 0.36, at: 0.32, rate: 1.133, db: -1 }], [of, { from: 0.08, len: 1.1, at: 0.64, rate: 1.272, out: 0.35 }]];
/** A roll: the weight of it, cloth, and a little mail. */
const roll = (of, part, cloth, mail) => [[of, { ...part, eq: "lowpass=f=200" }], ["kenney", { in: `OGG/${cloth}.ogg`, at: 0.12, db: -12 }], ["rpg80", { in: `${mail}.ogg`, at: 0.16, db: -20 }]];
const SWISH = "battle_sound_effects/swish_4.wav";

const COIN = ["rpg", { in: "RPG Sound Pack/inventory/coin2.wav", from: 0.37 }];

/** By the recorded set each stands in for (web/src/audio/samples.ts): takes, each a list of [source, part]. */
export const TAKES = {
	swing_l: [[["rpg", { in: "RPG Sound Pack/battle/swing.wav" }]], [["rpg", { in: "RPG Sound Pack/battle/swing3.wav" }]], [["whoosh9", { from: 0.05 }]]],
	swing_h: [[["whoosh10", { from: 0.176, rate: 0.6, eq: low(12) }]], [["whoosh9", { rate: 0.6, eq: low(12) }]], [["battle", { in: SWISH, rate: 0.5, eq: low(14, 300) }]]],
	parry: [[sword(4, 0.03)], [sword(8, 0.125)], [sword(10, 0.185)]],
	crit: [[fell("hit_12"), fell("metal_falling_02", { db: -4 })], [fell("hit_01"), sword(10, 0.185, -5)], [["cut", { from: 0.07 }], sword(4, 0.03, -6)]],
	hurt: [1, 2, 3].map((n) => [["men", { in: `ogg/hit${n}.ogg` }]]),
	dodge: [roll("battle", { in: SWISH, rate: 0.5 }, "beltHandle2", "chain_01"), roll("whoosh10", { rate: 0.55 }, "clothBelt", "chain_02"), roll("whoosh9", { rate: 0.5 }, "clothBelt2", "chain_01")],
	thud: [[fell("metal_falling_02")], [fell("metal_falling_01", { from: 0.27 })], [fell("falling_05")]],
	ember: [["06", 0, 14], ["04", 0.1, 16], ["05", 0.1, 13]].map(([n, from, db]) => [["rpg80", { in: `spell_fire_${n}.ogg`, from, eq: low(db, 600) }]]),
	fibre: [[quiver("05", 0.15)], [quiver("06", 0)], [quiver("02", 0.4)]],
	pickup: [[COIN, ["rpg80", { in: "item_coins_03.ogg", at: 0.05, eq: high(8, 5000), db: -4 }]], [["rpg80", { in: "item_coins_03.ogg", eq: high(8, 5000) }]], [COIN]],
	craft: [forge([1, 2, 4]), forge([2, 4, 1]), forge([4, 1, 2])],
	quest: [call("horn5"), call("horn1")],
	gate: [[["grinding", { from: 4, len: 4 }], ["chain", { from: 0, len: 4, db: -4 }]]],
	growl: [[["zombie7", { len: 1.6, rate: 0.85, out: 0.4 }]], [["zombie6", { rate: 0.85, out: 0.3 }]], [["cat", { from: 3.55, len: 1.4, rate: 0.9, out: 0.4 }]]],
};

/** Loops: source, where the quiet stretch begins, how long it is, and its filter. */
export const BEDS = {
	amb_wind: ["wind", 62.5, 14, "highpass=f=160,highpass=f=160,lowpass=f=360,lowpass=f=360"],
	amb_forest: ["forest", 6.5, 15, "highpass=f=1200"],
	amb_night: ["cricket", 0.2, 8, "highpass=f=2000"],
	amb_rain: ["rain", 30, 12, `highpass=f=500,${high(14, 3500)}`],
	amb_water: ["stream", 43, 10, ""],
};

const ffmpeg = (args, input) => execFileSync("ffmpeg", ["-v", "error", ...args], { input, maxBuffer: 1 << 28 });
const floats = (raw) => new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));

/** The original on this computer, fetched when it is not there; for a pack, one member of it. */
function original(work, key, member) {
	const s = SOURCES[key];
	const dir = join(work, "free");
	const file = join(dir, basename(s.url));
	mkdirSync(dir, { recursive: true });
	if (!existsSync(file)) {
		execFileSync("curl", ["-sSfL", "--retry", "3", "-o", `${file}.part`, s.url]);
		renameSync(`${file}.part`, file);
	}
	if (!original.checked.has(file)) {
		const sum = createHash("sha256").update(readFileSync(file)).digest("hex");
		if (sum !== s.sha256) throw new Error(`${s.url} is not the recording that was chosen: ${sum}`);
		original.checked.add(file);
	}
	if (!member) return file;
	const one = join(dir, `${key}__${member.replaceAll("/", "__")}`);
	if (!existsSync(one)) writeFileSync(one, execFileSync("unzip", ["-p", file, member], { maxBuffer: 1 << 28 }));
	return one;
}
original.checked = new Set();

function decode(path, from, len, filter, channels) {
	return floats(ffmpeg([...(from ? ["-ss", String(from)] : []), ...(len ? ["-t", String(len)] : []), "-i", path, "-af", filter, "-ac", String(channels), "-ar", String(RATE), "-f", "f32le", "pipe:1"]));
}

/** The loudest 50 ms of a sound with one channel: how the web game matches its takes (web/src/audio/samples.ts level). */
export const loudest = (x, web) => web.level({ numberOfChannels: 1, sampleRate: RATE, length: x.length, getChannelData: () => x });

const toPeak = (x, peak) => {
	let top = 1e-9;
	for (const v of x) top = Math.max(top, Math.abs(v));
	return x.map((v) => (v / top) * peak);
};
export const pcm = (x) => Buffer.from(Int16Array.from(x, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32767)))).buffer);

/** One take: its parts set to the same loudness, then to their own, and laid where they belong; `held` is how loud the
 *  sound is that it stands in for. */
export function take(work, parts, web, held = 0) {
	const laid = parts.map(([of, p]) => {
		const filter = [`aresample=${RATE}`, p.rate ? `asetrate=${Math.round(RATE * p.rate)},aresample=${RATE}` : "", p.eq ?? ""].filter(Boolean).join(",");
		const x = decode(original(work, of, p.in), p.from, p.len, filter, 1);
		const gain = 10 ** ((p.db ?? 0) / 20) / loudest(x, web);
		const rise = 0.002 * RATE, fall = Math.min(x.length / 2, (p.out ?? 0.03) * RATE);
		return { at: Math.round((p.at ?? 0) * RATE), x: x.map((v, i) => v * gain * Math.min(1, i / rise, (x.length - 1 - i) / fall)) };
	});
	const sum = new Float32Array(Math.max(...laid.map((l) => l.at + l.x.length)));
	for (const l of laid) l.x.forEach((v, i) => (sum[l.at + i] += v));
	const x = toPeak(sum, 0.89);
	// a raw recording is all peak beside a finished one: rounding up to 5 dB of it off spares the limiter in the game
	const push = Math.min(1.8, held / loudest(x, web) / 1.25);
	if (push <= 1) return x;
	return toPeak(floats(ffmpeg(["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-af", `alimiter=level_in=${push}:limit=0.89:attack=1:release=40:level=0:latency=1`, "-f", "f32le", "pipe:1"], Buffer.from(x.buffer))), 0.89);
}

/** A loop in two channels: what follows its end is laid over its beginning, so that nobody hears where it turns. */
export function bed(work, [of, from, len, eq]) {
	const over = 1.5;
	const x = decode(original(work, of), from, len + over, [`aresample=${RATE}`, eq].filter(Boolean).join(","), 2);
	const n = Math.round(len * RATE), m = Math.min(Math.round(over * RATE), x.length / 2 - n);
	const y = x.slice(0, n * 2);
	for (let i = 0; i < m; i++) {
		const a = (i / m) * (Math.PI / 2);
		for (const c of [0, 1]) y[i * 2 + c] = x[i * 2 + c] * Math.sin(a) + x[(n + i) * 2 + c] * Math.cos(a);
	}
	return toPeak(y, 0.7);
}

/** The rows of audio/CREDITS.md: file, what it is made of, whose, where from. */
export function credits() {
	const rows = [];
	const row = (file, parts) => rows.push(`| \`${file}\` | ${parts.map(([of, member]) => `"${SOURCES[of].title}"${member ? ` (\`${basename(member)}\`)` : ""} by ${SOURCES[of].by}, ${SOURCES[of].page}`).join("; ")} | CC0 1.0 |`);
	const once = (parts) => [...new Map(parts.map(([of, p]) => [of + (p.in ?? ""), [of, p.in]])).values()];
	for (const [set, takes] of Object.entries(TAKES)) takes.forEach((parts, i) => row(`free/${set}_${i + 1}.ogg`, once(parts)));
	for (const [id, [of]] of Object.entries(BEDS)) row(`free/${id}.ogg`, [[of]]);
	return rows;
}
