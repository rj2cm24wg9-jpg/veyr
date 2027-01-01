/**
 * Graphics presets: what the player picks in Settings, what each preset means, and which one a device starts on.
 * Most of the game branches on a three-step `Tier`. Ultra and Cinematic are its High plus the extras listed in `Gfx`,
 * so code that only knows three tiers keeps working; code that wants more reads the matching `Gfx` level.
 */
export type Tier = "low" | "medium" | "high";
export type Quality = Tier | "ultra" | "cinematic";

export const QUALITIES: readonly Quality[] = ["low", "medium", "high", "ultra", "cinematic"];

/** One level per feature. Every level is a small whole number (or a flag) so that it can be stored, shown and compared. */
export type Gfx = {
  /** share of the preset's own resolution that is rendered, 0.5 to 1 */
  scale: number;
  /** lower the resolution a step at a time when frames run long, before a preset is dropped */
  adaptive: boolean;
  /** 0 none, 1 near, 2 far, 3 far with a second, closer map, 4 as 3 with edges that soften with distance */
  shadows: number;
  /** how far trees and rocks are drawn: see VIEW_METRES */
  view: number;
  /** how far grass grows and how thickly: see GRASS_METRES and GRASS_DENSITY */
  grass: number;
  /** 0 painted textures made in code, 1 photographed surfaces, 2 the same at twice the resolution */
  surfaces: number;
  /** 0 a flat deck, 1 lit clouds, 2 lit clouds in more layers */
  clouds: number;
  /** ambient occlusion: 0 off, 1 on, 2 finer */
  ao: number;
  reflections: boolean;
  shafts: boolean;
  bloom: boolean;
};

export const VIEW_METRES = [95, 150, 200, 270, 340] as const;
export const GRASS_METRES = [0, 40, 60, 85, 120] as const;
export const GRASS_DENSITY = [0, 0.6, 1, 1.35, 1.7] as const;
/** the most canvas pixels drawn per CSS pixel */
export const PIXEL_CAP: Record<Quality, number> = { low: 1, medium: 1.5, high: 2, ultra: 2, cinematic: 2.5 };

const LOW: Gfx = { scale: 1, adaptive: true, shadows: 0, view: 0, grass: 0, surfaces: 0, clouds: 0, ao: 0, reflections: false, shafts: false, bloom: false };
const MEDIUM: Gfx = { ...LOW, shadows: 1, view: 1, grass: 1, surfaces: 1, clouds: 1, bloom: true };
const HIGH: Gfx = { ...MEDIUM, shadows: 3, view: 2, grass: 2, ao: 1, reflections: true, shafts: true };
const ULTRA: Gfx = { ...HIGH, shadows: 4, view: 3, grass: 3, surfaces: 2, clouds: 2, ao: 2 };
const CINEMATIC: Gfx = { ...ULTRA, view: 4, grass: 4, adaptive: false };
export const PRESETS: Record<Quality, Gfx> = { low: LOW, medium: MEDIUM, high: HIGH, ultra: ULTRA, cinematic: CINEMATIC };

export const tierOf = (q: Quality): Tier => (q === "low" || q === "medium" ? q : "high");
/** the preset below, or null on Low */
export const below = (q: Quality): Quality | null => QUALITIES[QUALITIES.indexOf(q) - 1] ?? null;
export const isQuality = (v: unknown): v is Quality => QUALITIES.includes(v as Quality);

type Option = { key: keyof Gfx; label: string; needs: Tier; values: readonly (readonly [number | boolean, string])[] };
const ON_OFF = [[true, "On"], [false, "Off"]] as const;
/** The settings a player can change one at a time. `needs` is the lowest tier whose picture can show the setting. */
export const GFX_OPTIONS: readonly Option[] = [
  { key: "scale", label: "Resolution", needs: "low", values: [[0.5, "50%"], [0.7, "70%"], [0.85, "85%"], [1, "Full"]] },
  { key: "adaptive", label: "Adaptive resolution", needs: "low", values: ON_OFF },
  { key: "view", label: "View distance", needs: "low", values: [[0, "Near"], [1, "Medium"], [2, "Far"], [3, "Farther"], [4, "Farthest"]] },
  { key: "shadows", label: "Shadows", needs: "medium", values: [[0, "Off"], [1, "Near"], [2, "Far"], [3, "Sharp"], [4, "Soft"]] },
  { key: "grass", label: "Grass", needs: "medium", values: [[0, "Off"], [1, "Light"], [2, "Full"], [3, "Thick"], [4, "Lush"]] },
  { key: "surfaces", label: "Surface detail", needs: "medium", values: [[0, "Painted"], [1, "Detailed"], [2, "Finest"]] },
  { key: "clouds", label: "Clouds", needs: "medium", values: [[0, "Simple"], [1, "Lit"], [2, "Rich"]] },
  { key: "bloom", label: "Glow", needs: "medium", values: ON_OFF },
  { key: "ao", label: "Contact shading", needs: "high", values: [[0, "Off"], [1, "On"], [2, "Fine"]] },
  { key: "reflections", label: "Reflections", needs: "high", values: ON_OFF },
  { key: "shafts", label: "Light shafts", needs: "high", values: ON_OFF },
];

const RANK: Record<Tier, number> = { low: 0, medium: 1, high: 2 };
/** The options that do something on this preset. */
export const optionsFor = (q: Quality): readonly Option[] => GFX_OPTIONS.filter((o) => RANK[tierOf(q)] >= RANK[o.needs]);

/** A preset with the player's own changes on top. Anything that is not a listed value for this preset is ignored. */
export function resolveGfx(q: Quality, own: Partial<Gfx> = {}): Gfx {
  const out: Record<string, number | boolean> = { ...PRESETS[q] };
  for (const o of optionsFor(q)) if (o.values.some(([v]) => v === own[o.key])) out[o.key] = own[o.key]!;
  return out as Gfx;
}

/** Only what differs from the preset, so that a later change to a preset reaches players who left that setting alone. */
export function ownChanges(q: Quality, g: Gfx): Partial<Gfx> {
  return Object.fromEntries(optionsFor(q).filter((o) => g[o.key] !== PRESETS[q][o.key]).map((o) => [o.key, g[o.key]]));
}

type Store = Pick<Storage, "getItem" | "setItem">;
/** `quality` keeps holding one of the three tiers: the test scripts write it, and an older cached build must be able to read it. */
const KEYS = { tier: "veyrmarch.quality", preset: "veyrmarch.preset", own: "veyrmarch.gfx" } as const;

/** What the player last chose, or null on a first visit. */
export function storedQuality(s: Store): Quality | null {
  const tier = s.getItem(KEYS.tier), preset = s.getItem(KEYS.preset);
  if (!isQuality(tier)) return null;
  return isQuality(preset) && tierOf(preset) === tier ? preset : tier;
}
export function storedChanges(s: Store): Partial<Gfx> {
  try {
    const own: unknown = JSON.parse(s.getItem(KEYS.own) ?? "{}");
    return own && typeof own === "object" ? own : {};
  } catch {
    return {};
  }
}
export function storeQuality(s: Store, q: Quality, own: Partial<Gfx>) {
  s.setItem(KEYS.tier, tierOf(q));
  s.setItem(KEYS.preset, q);
  s.setItem(KEYS.own, JSON.stringify(own));
}

export type Device = { gpu: string; touch: boolean };

/**
 * The preset a first visit starts on. The title screen draws the whole of Hearthfen, so a guess that is too high hangs a
 * weak machine before its owner can reach Settings: only hardware known to be strong is raised, anything unknown stays on
 * Low, and Cinematic is never chosen for anyone.
 */
export function guessQuality({ gpu, touch }: Device): Quality {
  const is = (re: RegExp) => re.test(gpu);
  if (touch || !gpu || is(/swiftshader|llvmpipe|softpipe|software|basic render/i)) return "low";
  if (is(/apple m\d+ (pro|max|ultra)/i)) return "ultra";
  if (is(/apple m\d/i)) return "high";
  // Safari on a Mac says only "Apple GPU", for an old Intel machine as for a new one
  if (is(/apple gpu/i)) return "medium";
  if (is(/nvidia|geforce|quadro/i)) {
    if (is(/rtx (?:[3-9]0[6-9]0|[a-z]?[4-9]\d{3})/i)) return "ultra";
    // Firefox reports every recent card as "GeForce GTX 980, or similar"
    return is(/rtx|gtx (?:9[78]0|10[678]0|16\d0)/i) ? "high" : is(/gtx|mx\d{3}/i) ? "medium" : "low";
  }
  if (is(/radeon rx (?:6[7-9]|7[7-9]|90)\d{2}/i)) return "ultra";
  if (is(/radeon rx [5-9]\d{3}/i) || is(/arc\S* [ab][57]\d0\b/i)) return "high";
  if (is(/radeon (?:rx|r9|\d{3}m)|iris\S* xe|\barc\b/i)) return "medium";
  return "low";
}

/** The name of the graphics chip, from a context that is thrown away again. Empty when the browser will not say. */
export function probeGpu(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return "";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return "";
  }
}

const WINDOW = 1.5; // seconds of frames behind each decision
const STEP = 0.1;
const SLOW = 50; // frames a second under which resolution is lowered
const EASY = 57; // and over which it may be given back
const REST = 30; // seconds without another try after a step up that was one too many
const GIVE_UP = 60; // and after a step down that bought nothing
/** How far down each preset may take its resolution. Low starts from fewer pixels, so it may give up fewer of them. */
export const FLOOR: Record<Tier, number> = { low: 0.7, medium: 0.6, high: 0.6 };
const FULL = 0.6; // the share of a frame spent in the game's own code from which the processor is what holds it up

/**
 * Adaptive resolution. Lowers `share` a step at a time while frames run long and gives it back when there is room. If a
 * step down buys nothing, the graphics chip was not what held the frame up (a busy processor, a 30 Hz screen, a phone
 * saving power), so the step is taken back and the picture is left alone for a while.
 */
export class Pace {
  share = 1;
  #floor: number;
  #t = 0;
  #n = 0;
  #easy = 0;
  #rest = 0;
  #before = 0; // frames a second before the step down that is being judged; 0 when none is
  #from = 1; // and the share it was taken from
  #work = 0;
  #busy = 0; // share of the last window spent in the game's own code
  #raised = false;
  #fps = 60; // of the last window
  #trial: "" | "on" | "failed" = ""; // at the floor and at 30 a second: is that the screen, or the chip?
  constructor(floor = 0.6) {
    this.#floor = floor;
  }
  get atFloor() {
    return this.share <= this.#floor + 1e-6 || this.#rest > 0;
  }
  /** Start again at full resolution, for a preset that may go down to `floor` of it. */
  reset(floor = this.#floor) {
    this.#floor = floor;
    this.share = 1;
    this.#t = this.#n = this.#easy = this.#rest = this.#before = this.#work = this.#busy = 0;
    this.#raised = false;
    this.#trial = "";
  }
  #to(share: number) {
    this.share = Math.round(Math.min(1, Math.max(this.#floor, share)) * 100) / 100;
    return true;
  }
  /**
   * Frames a second under which a whole preset should go. Resolution comes first, so until that is spent only a hopeless
   * rate counts. Then anything short of smooth does, as long as the machine is really the limit: a rate that stays low
   * with time to spare in every frame is a 30 Hz screen or a phone saving power, and a plainer picture would not help it.
   */
  dropAt() {
    if (!this.atFloor) return 15;
    return this.#busy > FULL || (this.share <= this.#floor + 1e-6 && (!this.#capped || this.#trial === "failed")) ? 45 : 24;
  }
  /** Thirty a second with time to spare: as likely a screen or a battery saver as a chip that can do no more. */
  get #capped() {
    return Math.abs(this.#fps - 30) < 1.5 && this.#busy <= FULL;
  }
  /**
   * Feed the real length of one frame in seconds, and how much of it the game's own code took. True when `share` has
   * changed.
   */
  frame(dt: number, work = 0): boolean {
    if (dt > 0.25) return false; // a hidden tab or a loading hitch says nothing about drawing
    this.#t += dt;
    this.#n++;
    this.#work += work;
    this.#rest = Math.max(0, this.#rest - dt);
    if (this.#t < WINDOW) return false;
    const fps = (this.#fps = this.#n / this.#t);
    this.#busy = this.#work / this.#t;
    this.#t = this.#n = this.#work = 0;
    if (this.#trial === "on") {
      const same = this.#capped;
      this.#trial = same ? "" : "failed";
      this.#rest = GIVE_UP;
      return !same && this.#to(this.#floor);
    }
    if (this.#before) {
      const gained = fps > this.#before * 1.05;
      this.#before = 0;
      if (!gained) {
        this.#rest = GIVE_UP;
        return this.#to(this.#from);
      }
    }
    if (fps < SLOW) {
      this.#easy = 0;
      if (this.#raised) this.#rest = REST; // the step up was one too many: go back, and stay there for a while
      else if (this.#rest > 0) return false;
      if (this.share <= this.#floor + 1e-6) {
        if (this.#trial || !this.#capped) return false;
        this.#trial = "on"; // full resolution for one window: if it comes just as fast, the pixels were given up for nothing
        return this.#to(1);
      }
      this.#before = this.#raised ? 0 : fps;
      this.#raised = false;
      this.#from = this.share;
      // far off the mark, go most of the way at once: the time to draw goes with the number of pixels
      const near = Math.ceil(this.share * Math.sqrt(fps / EASY) * 10) / 10;
      return this.#to(Math.min(this.share - STEP, near));
    }
    this.#raised = false;
    this.#easy = fps > EASY ? this.#easy + WINDOW : 0;
    if (this.#easy < 10 || this.share >= 1 || this.#rest > 0) return false;
    this.#easy = 0;
    this.#raised = true;
    return this.#to(this.share + STEP);
  }
}
