/**
 * The one list of every cue the native game can play, and how each is made from the web game's own code.
 *
 * `call` runs a method of web/src/game/engine/audio.ts: the recorded takes it asks for become layers that
 * play those files, and whatever it synthesises on top is rendered to a layer of its own.
 * `run` is for sounds written inline somewhere else in the web game; it repeats those calls with the same
 * numbers, and `src` names the web lines it repeats, so the build and the test notice if one changes.
 * `river`, `tub` and `box` run the matching web modules.
 *
 * bus: Effects, Ambience, Music, Interface, Voice, Chat. pri: higher wins when the pool is full.
 * limit: voices of this cue at once. gain: applied on top of the layers. positional: false for sounds that
 * belong to the player's own screen.
 */

const call = (id, method, args, extra = {}) => ({ id, call: [method, ...args], bus: "Effects", pri: 5, limit: 4, ...extra });
const own = (id, src, run, extra = {}) => ({ id, src, run, bus: "Effects", pri: 5, limit: 2, ...extra });

export const MATERIALS = { wood: "mat_wood", fibre: "mat_fibre", iron: "mat_iron", copper: "mat_copper", flint: "mat_flint", rock: "mat_stone" };
export const SURFACES = ["grass", "dirt", "stone", "wood"];
export const RIVER = ["leap", "fall", "rise", "foot", "patter", "land", "call", "reeds", "heron", "whirr", "skip", "sink", "clack", "kindle", "dart"];
/** Every pitch the web game rings a bell at. */
export const BELLS = [110, 125, 140, 150, 172, 194, 196, 216, 220, 294, 330, 392, 523, 660, 784, 880];
/** Cookie's lullaby: each note once; scripts/audio/sound.gd keeps the order. */
export const LULLABY = [76, 79, 76, 72, 74, 76, 74, 71, 72, 74, 76, 79, 81, 79, 76, 74, 72, 71, 72, 74, 72, 67, 69, 71, 72];
/** Drip pitches of the caves that have their own water (caveAir.ts and its callers). */
export const DRIPS = [620, 740, 980];
const RIME_NOTES = [523, 587, 698, 784, 880, 1047];

const INLINE_LIFT = "world/cutLift.ts";

export const CUES = [
	// ------------------------------------------------------------ the fight
	call("swing_light", "swing", [false], { pri: 4, limit: 3 }),
	call("swing_heavy", "swing", [true], { pri: 5, limit: 3 }),
	call("hit_light", "hit", [false, false], { pri: 6 }),
	call("hit_light_soft", "hit", [false, true], { pri: 6 }),
	call("hit_heavy", "hit", [true, false], { pri: 7 }),
	call("hit_heavy_soft", "hit", [true, true], { pri: 7 }),
	call("hurt", "hurt", [], { pri: 9, limit: 2 }),
	call("block", "block", [], { pri: 7, limit: 2 }),
	call("crit", "crit", [], { pri: 8, limit: 2 }),
	call("parry", "parry", [], { pri: 9, limit: 2 }),
	call("dodge", "dodge", [], { pri: 6, limit: 2 }),
	call("death", "death", [], { pri: 10, limit: 2 }),
	call("ember", "ember", [], { pri: 8, limit: 2 }),
	call("burn", "burn", [], { pri: 4, limit: 2 }),
	call("thud", "thud", [], { pri: 7, limit: 3 }),
	call("charge", "charge", [], { pri: 7, limit: 2 }),
	call("beam", "beam", [], { pri: 7, limit: 2 }),
	call("wind", "wind", [], { pri: 5, limit: 2 }),

	// ------------------------------------------------------------ feet
	...SURFACES.map((s) => call(`step_${s}`, "step", [s], { pri: 2, limit: 6 })),

	// ------------------------------------------------------------ mining, chopping, gathering
	...Object.entries(MATERIALS).map(([m, item]) => call(`gather_${m}`, "gather", [item], { pri: 5, limit: 3 })),
	...Object.entries(MATERIALS).map(([m, item]) => call(`spent_${m}`, "spent", [item], { pri: 6, limit: 2 })),

	// ------------------------------------------------------------ hands, packs, menus
	call("pickup", "pickup", [], { bus: "Interface", pri: 6, limit: 3, positional: false }),
	call("craft", "craft", [], { bus: "Interface", pri: 6, limit: 2, positional: false }),
	call("ui", "ui", [], { bus: "Interface", pri: 3, limit: 2, positional: false }),
	call("deny", "deny", [], { bus: "Interface", pri: 5, limit: 1, positional: false }),
	call("reward", "reward", [], { bus: "Interface", pri: 9, limit: 1, positional: false }),
	call("quest", "quest", [], { bus: "Interface", pri: 8, limit: 1, positional: false }),
	call("gate", "gate", [], { pri: 8, limit: 1 }),

	// ------------------------------------------------------------ creatures
	call("growl", "growl", [], { pri: 6, limit: 3 }),
	call("yelp", "yelp", [], { limit: 2 }),
	call("shriek", "shriek", [], { limit: 3 }),
	call("chitter", "chitter", [], { limit: 3 }),
	call("howl", "howl", [], { pri: 6, limit: 2 }),
	call("screech", "screech", [], { limit: 2 }),
	call("gurgle", "gurgle", [], { limit: 2 }),
	call("roar", "roar", [], { pri: 8, limit: 2 }),
	call("wail", "wail", [], { pri: 6, limit: 2 }),
	call("draw", "draw", [], { pri: 7, limit: 3 }),
	call("twang", "twang", [], { pri: 7, limit: 3 }),
	call("clack", "clack", [], { pri: 4, limit: 3 }),
	call("squeak", "squeak", [], { pri: 4, limit: 2 }),
	own("deer_snort", [["play/mobs.ts", 'this.sfx.hiss(0.16, 620']], (a) => a.hiss(0.16, 620, 0.06, { type: "lowpass", to: 380 }), { pri: 2 }),

	// ------------------------------------------------------------ bells
	...BELLS.map((f) => call(`bell_${f}`, "bell", [1, f], { pri: 8, limit: 3 })),
	own("second_bell", [["Game.ts", "audio.bell(0.3 * loud, 330)"], ["Game.ts", "audio.tone(82, 2.6"]], (a) => { a.bell(0.3, 330); a.tone(82, 2.6, "sine", 0.14, { to: 70, attack: 0.05 }); }, { pri: 8, limit: 1 }),

	// ------------------------------------------------------------ Boe
	own("boe_hiss", [["play/bosses/boe.ts", "this.sfx.hiss(0.25, 2600"]], (a) => a.hiss(0.25, 2600, 0.08, { type: "bandpass" })),
	own("boe_breath", [["play/bosses/boe.ts", "this.sfx.hiss(0.4, 380"]], (a) => a.hiss(0.4, 380, 0.3, { type: "lowpass" })),
	own("boe_whine", [["play/bosses/boe.ts", "this.sfx.tone(1150"], ["play/bosses/boe.ts", "this.sfx.tone(980"]], (a) => { a.tone(1150, 0.5, "sine", 0.13, { to: 650 }); a.tone(980, 0.7, "sine", 0.11, { to: 520, delay: 0.6 }); }, { pri: 7 }),
	own("boe_ping", [["play/bosses/boe.ts", "this.sfx.tone(2400"]], (a) => a.tone(2400, 0.12, "square", 0.06, { to: 1200 })),

	// ------------------------------------------------------------ caves and their sights
	...DRIPS.map((pitch) => own(`cave_drip_${pitch}`, [["world/caveAir.ts", "audio.tone(f, 0.1"]], null, { bus: "Ambience", pri: 1, limit: 3, takes: [0, 1, 2, 3, 4].map((k) => (a) => { const f = pitch + k * 95; a.tone(f, 0.1, "sine", 0.07, { to: f * 1.7 }); }) })),
	own("rime_chime", [["world/rimeGate.ts", "[1318, 1760, 1976, 2637, 3520]"]], (a) => [1318, 1760, 1976, 2637, 3520].forEach((f, i) => a.tone(f, 1.5 - i * 0.12, "sine", 0.055 - i * 0.007, { delay: i * 0.11, attack: 0.01 })), { bus: "Ambience" }),
	...RIME_NOTES.map((n, i) => own(`rime_bloom_${i}`, [["world/rimeTrail.ts", "audio.tone(NOTES[next % NOTES.length] * 2"]], (a) => a.tone(n * 2, 0.5, "sine", 0.03, { attack: 0.01 }), { bus: "Ambience", pri: 3 })),
	own("rime_song", [["world/rimeTrail.ts", "[262, 392, 523, 784, 1175, 1568]"]], (a) => [262, 392, 523, 784, 1175, 1568].forEach((f, i) => a.tone(f, 2.6 - i * 0.2, "sine", 0.06 - i * 0.007, { delay: i * 0.3, attack: 0.05 })), { bus: "Ambience", pri: 7, limit: 1 }),
	own("warm_song", [["world/warmHollow.ts", "[1568, 1175, 784, 523, 392]"]], (a) => [1568, 1175, 784, 523, 392].forEach((f, i) => a.tone(f, 2.2, "sine", 0.045, { delay: 0.5 + i * 0.28, attack: 0.04 })), { bus: "Ambience", pri: 7, limit: 1 }),

	// ------------------------------------------------------------ the cut lift
	own("lift_nineteenth", [[INLINE_LIFT, "audio.tone(660, 1.4"], [INLINE_LIFT, "audio.tone(990, 1.8"], [INLINE_LIFT, "audio.tone(1450, 0.12"]], (a) => {
		a.tone(660, 1.4, "sine", 0.05, { attack: 0.004 });
		a.tone(990, 1.8, "sine", 0.02, { attack: 0.02 });
		a.tone(1450, 0.12, "triangle", 0.06, { delay: 0.55, to: 900, attack: 0.002 });
		a.tone(210, 0.25, "triangle", 0.12, { delay: 0.62, to: 130, attack: 0.002 });
	}),
	own("lift_knock", [[INLINE_LIFT, "audio.tone(196, 0.16"], [INLINE_LIFT, "audio.tone(1240, 0.3"], [INLINE_LIFT, "audio.hiss(0.04, 1500"]], (a) => {
		a.tone(196, 0.16, "triangle", 0.2, { to: 120 });
		a.tone(1240, 0.3, "sine", 0.035, { attack: 0.002 });
		a.hiss(0.04, 1500, 0.12, { q: 1.2 });
	}, { limit: 3 }),
	own("lift_pull", [[INLINE_LIFT, "const pull = () =>"], [INLINE_LIFT, "const listen = () =>"]], (a) => { a.hiss(0.25, 2400, 0.05, { to: 1500 }); a.tone(880, 1.3, "sine", 0.07, { attack: 0.002 }); }),
	own("lift_listen", [[INLINE_LIFT, "const listen = () =>"]], (a) => a.hiss(0.25, 2400, 0.05, { to: 1500 })),
	/** pitch = (520 + lamp.out * 5) / 520, gain = max(0.25, 1 - lamp.out / 60) */
	own("lift_lamp", [[INLINE_LIFT, "audio.tone(520 + l.out * 5"]], (a) => a.tone(520, 0.5, "sine", 0.03, { attack: 0.004 }), { pri: 3, limit: 4 }),
	own("lift_pass", [[INLINE_LIFT, "audio.tone(92, 0.7"]], (a) => { a.tone(92, 0.7, "sawtooth", 0.028, { to: 70, attack: 0.12 }); a.hiss(0.5, 620, 0.03, { to: 380 }); }),
	own("lift_reply", [[INLINE_LIFT, "audio.tone(98, 1.6"]], (a) => a.tone(98, 1.6, "triangle", 0.12, { to: 82 }), { pri: 7 }),
	own("lift_reply_far", [[INLINE_LIFT, "audio.tone(131, 0.9"]], (a) => { a.tone(131, 0.9, "triangle", 0.1, { to: 98 }); a.tone(830, 0.8, "sine", 0.018, { attack: 0.004 }); }, { pri: 7 }),
	own("lift_empty", [[INLINE_LIFT, "audio.tone(330, 1.6"]], (a) => a.tone(330, 1.6, "triangle", 0.07, { to: 290, attack: 0.002 })),
	own("lift_down", [[INLINE_LIFT, "audio.tone(74, 3,"]], (a) => a.tone(74, 3, "sawtooth", 0.035, { to: 58, attack: 0.2 }), { pri: 6 }),
	own("lift_up", [[INLINE_LIFT, "audio.tone(74, 2.2"]], (a) => a.tone(74, 2.2, "sawtooth", 0.03, { to: 58, attack: 0.2 }), { pri: 6 }),
	own("lift_start", [[INLINE_LIFT, "audio.tone(70, 1.6"]], (a) => a.tone(70, 1.6, "sawtooth", 0.05, { to: 96, attack: 0.3 }), { pri: 6 }),
	own("lift_creak", [[INLINE_LIFT, "audio.tone(150 + 40 * Math.sin(t * 3)"]], null, { pri: 2, takes: [110, 150, 190].map((f) => (a) => { a.tone(f, 0.18, "triangle", 0.035, { to: 110 }); a.hiss(0.12, 480, 0.03, { to: 300 }); }) }),
	own("lift_arrive", [[INLINE_LIFT, "audio.tone(98, 1.8"]], (a) => a.tone(98, 1.8, "triangle", 0.16, { to: 70 }), { pri: 7 }),
	own("lift_answer", [[INLINE_LIFT, "audio.tone(131, 0.3"]], (a) => { a.tone(131, 0.3, "triangle", 0.13, { to: 78 }); a.tone(830, 0.5, "sine", 0.016, { attack: 0.004 }); }, { pri: 7 }),

	// ------------------------------------------------------------ the creek
	...RIVER.map((r) => ({ id: `river_${r}`, river: r, bus: "Ambience", pri: 2, limit: 2 })),

	// ------------------------------------------------------------ the spoil tub (scripts/audio/tub_sound.gd plays these as the web's tubSound does)
	{ id: "tub_rumble", tub: "rumble", bus: "Effects", pri: 4, limit: 2 },
	{ id: "tub_hum", tub: "hum", bus: "Effects", pri: 3, limit: 2 },
	{ id: "tub_joint", tub: "joint", bus: "Effects", pri: 4, limit: 3 },
	{ id: "tub_brake", tub: "brake", bus: "Effects", pri: 5, limit: 1 },
	{ id: "tub_hinge", tub: "hinge", bus: "Effects", pri: 5, limit: 1 },
	{ id: "tub_slide", tub: "slide", bus: "Effects", pri: 5, limit: 1 },
	{ id: "tub_tip", tub: "tip", bus: "Effects", pri: 6, limit: 1 },
	{ id: "tub_frame", tub: "frame", bus: "Effects", pri: 6, limit: 1 },
	{ id: "tub_land", tub: "land", bus: "Effects", pri: 5, limit: 2 },
	own("scales_iron", [["world/seam-ride.ts", 'tone(196, 0.3, "triangle"']], (a) => a.tone(196, 0.3, "triangle", 0.12, { attack: 0.002 }), { pri: 7, limit: 1 }),
	own("scales_count", [["world/seam-ride.ts", "[587, 740, 880, 1175]"]], (a) => [587, 740, 880, 1175].forEach((f, i) => a.tone(f, 0.5, "triangle", 0.1, { delay: 0.18 + i * 0.11, attack: 0.004 })), { pri: 7, limit: 1 }),

	// ------------------------------------------------------------ the sky and far voices
	{ id: "thunder", nature: "thunder", bus: "Ambience", pri: 7, limit: 2 },
	{ id: "drip", nature: "drip", bus: "Ambience", pri: 1, limit: 2 },
	{ id: "wolf", nature: "wolf", bus: "Ambience", pri: 2, limit: 1 },
	{ id: "owl", far: "owl", bus: "Ambience", pri: 2, limit: 1 },
	{ id: "crow", far: "crow", bus: "Ambience", pri: 2, limit: 1 },

	// ------------------------------------------------------------ Cookie's music box, one file a note
	...[...new Set(LULLABY)].sort((a, b) => a - b).map((n) => ({ id: `box_${n}`, box: n, bus: "Music", pri: 6, limit: 3 })),
];

/** Noise the web filters live under the recorded beds, or in the place of one, rendered as seamless loops. [filter, hertz, q] */
export const NOISE_LOOPS = {
	wind_noise: ["lowpass", 380, 0.6], moan_noise: ["bandpass", 210, 9],
	rain_noise: ["highpass", 2600], water_noise: ["bandpass", 1600], leaf_noise: ["bandpass", 5200],
};

/** Methods of the web engine that make no sound of their own, so that the coverage check knows they were looked at. */
export const SILENT_METHODS = [
	"unlock", "setMuted", "setVolume", "setMusicMuted", "soundtrackState", "volume", "setListener", "stepFor", "forgetSteps",
	"spatialState", "samplesState", "theme", "muted", "musicMuted", "enabled", "footsteps", "tick", "tells",
];
/** Methods covered by something other than one `call` cue. */
export const METHOD_CUES = {
	river: RIVER.map((r) => `river_${r}`),
	thunder: ["thunder"],
	tone: [],
	hiss: [],
};
