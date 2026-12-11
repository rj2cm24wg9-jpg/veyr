/**
 * AUDIO-02 Batch 2 — SFX cue catalog.
 *
 * A *cue* is a gameplay meaning ("footstep on grass", "axe hits tree").
 * A *stem* is a file on disk without extension ("sfx/footstep_grass_02").
 *
 * Each cue finds its takes in the generated inventory by NAME PATTERN, unless
 * you pin exact stems in sfxPins.config.ts. Patterns were written WITHOUT
 * seeing the repo's filenames — run `node tools/audio02/inventory.mjs` and
 * read the coverage report before trusting them.
 *
 * Missing cues fall back along `fallback` (e.g. footstep.snow -> footstep.dirt),
 * so a gap degrades to a plausible sound instead of silence.
 */

export type SurfaceId = 'grass' | 'dirt' | 'stone' | 'wood' | 'sand' | 'snow' | 'water';

export type CueId =
  | `footstep.${SurfaceId}`
  | `land.${SurfaceId}`
  | 'gather.chop'
  | 'gather.fell'
  | 'gather.mine'
  | 'gather.break'
  | 'gather.pickup'
  | 'craft.hammer'
  | 'craft.saw'
  | 'craft.complete'
  | 'craft.fail'
  | 'combat.swing'
  | 'combat.hit'
  | 'combat.hitHeavy'
  | 'combat.block'
  | 'ui.click'
  | 'ui.confirm'
  | 'ui.deny';

export interface CueDef {
  /** Every regex must match the stem (case-insensitive). */
  all: RegExp[];
  /** No regex here may match. */
  not?: RegExp[];
  /** Only stems under this folder prefix. Default 'sfx/'. */
  under?: string;
  /** Next cue to try if this one has no takes. */
  fallback?: CueId;
  /** Positional (PannerNode) or flat (UI). */
  spatial: boolean;
  volume: number;
  /** ± semitones of random pitch per play. */
  pitchJitter: number;
  /** ± fraction of random volume per play. */
  volumeJitter: number;
  /** Minimum ms between plays of this cue from the same source. */
  minIntervalMs: number;
  /** Per-cue voice cap passed to SpatialAudio's per-key limit. */
  maxVoices?: number;
}

const STEP = /(foot ?step|footstep|\bsteps?\b|\bwalk|\brun\b|\brunning\b)/i;
const NOT_GATHER = [/chop|\baxe|\bmine|mining|pick ?axe/i];

const step = (surface: RegExp, fallback?: CueId): CueDef => ({
  all: [STEP, surface],
  not: [/land/i, ...NOT_GATHER],
  fallback,
  spatial: true,
  volume: 0.55,
  pitchJitter: 1.2,
  volumeJitter: 0.15,
  minIntervalMs: 180,
  maxVoices: 6,
});

const land = (surface: RegExp, fallback: CueId): CueDef => ({
  all: [/land|jump/i, surface],
  fallback,
  spatial: true,
  volume: 0.85,
  pitchJitter: 0.8,
  volumeJitter: 0.1,
  minIntervalMs: 250,
});

export const CUES: Record<CueId, CueDef> = {
  'footstep.grass': step(/grass|meadow|leaf|leaves/i, 'footstep.dirt'),
  'footstep.dirt': step(/dirt|soil|mud|gravel|earth|path/i, 'footstep.stone'),
  'footstep.stone': step(/stone|rock|cobble|concrete|tile/i),
  'footstep.wood': step(/wood|plank|board|deck/i, 'footstep.stone'),
  'footstep.sand': step(/sand/i, 'footstep.dirt'),
  'footstep.snow': step(/snow/i, 'footstep.dirt'),
  'footstep.water': step(/water|splash|puddle/i, 'footstep.dirt'),

  // Landing: louder, single hit. Falls back to that surface's footstep.
  'land.grass': land(/grass/i, 'footstep.grass'),
  'land.dirt': land(/dirt|soil|mud/i, 'footstep.dirt'),
  'land.stone': land(/stone|rock/i, 'footstep.stone'),
  'land.wood': land(/wood|plank/i, 'footstep.wood'),
  'land.sand': land(/sand/i, 'footstep.sand'),
  'land.snow': land(/snow/i, 'footstep.snow'),
  'land.water': land(/water|splash/i, 'footstep.water'),

  'gather.chop': {
    all: [/chop|\baxe|wood ?(cut|hit|chop)|tree ?hit/i],
    not: [STEP, /fall|fell|crash|break/i],
    spatial: true, volume: 0.8, pitchJitter: 1.5, volumeJitter: 0.12, minIntervalMs: 120,
  },
  'gather.fell': {
    all: [/(tree.*(fall|fell|crash|creak|break))|(timber)/i],
    fallback: 'gather.chop',
    spatial: true, volume: 1, pitchJitter: 0.5, volumeJitter: 0.05, minIntervalMs: 500,
  },
  'gather.mine': {
    all: [/\bmine|mining|pick ?axe|rock ?(hit|strike)|\bore\b/i],
    not: [STEP, /break|crumble|shatter/i],
    spatial: true, volume: 0.8, pitchJitter: 1.5, volumeJitter: 0.12, minIntervalMs: 120,
  },
  'gather.break': {
    all: [/(rock|stone|\bore\b).*(break|crumble|shatter|collapse)|(break|crumble|shatter).*(rock|stone|\bore\b)/i],
    fallback: 'gather.mine',
    spatial: true, volume: 0.95, pitchJitter: 0.8, volumeJitter: 0.05, minIntervalMs: 300,
  },
  'gather.pickup': {
    all: [/pick ?up|collect|loot|\bitems?\b|\bgrab/i],
    not: [/pick ?axe/i],
    fallback: 'ui.click',
    spatial: false, volume: 0.6, pitchJitter: 1, volumeJitter: 0.1, minIntervalMs: 60,
  },

  'craft.hammer': {
    all: [/hammer|anvil|forge|smith|nail/i],
    fallback: 'gather.mine',
    spatial: true, volume: 0.8, pitchJitter: 1.2, volumeJitter: 0.1, minIntervalMs: 150,
  },
  'craft.saw': {
    all: [/\bsaw|\bplane\b|\bcarv/i],
    fallback: 'gather.chop',
    spatial: true, volume: 0.7, pitchJitter: 0.8, volumeJitter: 0.1, minIntervalMs: 200,
  },
  'craft.complete': {
    all: [/craft|complete|success|confirm|done/i],
    not: [/fail|deny/i],
    fallback: 'ui.confirm',
    spatial: false, volume: 0.75, pitchJitter: 0, volumeJitter: 0, minIntervalMs: 250,
  },
  'craft.fail': {
    all: [/craft.*fail|fail.*craft/i],
    fallback: 'ui.deny',
    spatial: false, volume: 0.7, pitchJitter: 0, volumeJitter: 0, minIntervalMs: 250,
  },

  'combat.swing': {
    all: [/swing|whoosh|swish|swoosh|slash ?air|woosh/i],
    spatial: true, volume: 0.6, pitchJitter: 2, volumeJitter: 0.15, minIntervalMs: 80,
  },
  'combat.hit': {
    all: [/\bhits?\b|impact|punch|slash|\bstab|strike|thud/i],
    not: [STEP, /chop|\baxe|\bmine|pick ?axe|tree|rock|heavy|block|parry|shield/i],
    spatial: true, volume: 0.85, pitchJitter: 1.5, volumeJitter: 0.12, minIntervalMs: 50, maxVoices: 6,
  },
  'combat.hitHeavy': {
    all: [/heavy|\bcrit|smash|crush|\bslam/i],
    not: [STEP],
    fallback: 'combat.hit',
    spatial: true, volume: 1, pitchJitter: 1, volumeJitter: 0.05, minIntervalMs: 80,
  },
  'combat.block': {
    all: [/block|parry|shield|clang|deflect/i],
    spatial: true, volume: 0.9, pitchJitter: 1.2, volumeJitter: 0.1, minIntervalMs: 60,
  },

  'ui.click': {
    all: [/\bui\b|click|button|select|\bmenu|\btap\b/i],
    not: [/deny|error|fail|confirm/i],
    spatial: false, volume: 0.5, pitchJitter: 0, volumeJitter: 0, minIntervalMs: 40,
  },
  'ui.confirm': {
    all: [/confirm|accept|success|ok\b|positive/i],
    fallback: 'ui.click',
    spatial: false, volume: 0.6, pitchJitter: 0, volumeJitter: 0, minIntervalMs: 80,
  },
  'ui.deny': {
    all: [/deny|denied|error|fail|invalid|negative|buzz/i],
    not: [/craft/i],
    spatial: false, volume: 0.6, pitchJitter: 0, volumeJitter: 0, minIntervalMs: 120,
  },
};

export const CUE_IDS = Object.keys(CUES) as CueId[];

export interface Inventory {
  stems: Record<string, string[]>;
}

export type Pins = Partial<Record<CueId, string[]>>;

/** Stems a cue matches directly (pins win), without fallback. */
export function directTakes(cue: CueId, inv: Inventory, pins: Pins = {}): string[] {
  const pinned = pins[cue];
  if (pinned && pinned.length) return pinned.filter((s) => s in inv.stems);
  const def = CUES[cue];
  const under = def.under ?? 'sfx/';
  return Object.keys(inv.stems)
    .filter((s) => s.startsWith(under))
    .filter((s) => {
      const name = s.slice(under.length).replace(/[_\-./]+/g, ' ');
      return def.all.every((r) => r.test(name)) && !(def.not ?? []).some((r) => r.test(name));
    })
    .sort();
}

export interface Resolved {
  cue: CueId;
  /** Cue whose takes are actually used (differs when a fallback was taken). */
  source: CueId | null;
  takes: string[];
  chain: CueId[];
}

/** Takes for a cue, following fallbacks until something exists. */
export function resolveCue(cue: CueId, inv: Inventory, pins: Pins = {}): Resolved {
  const chain: CueId[] = [];
  let cur: CueId | undefined = cue;
  while (cur && !chain.includes(cur)) {
    chain.push(cur);
    const takes = directTakes(cur, inv, pins);
    if (takes.length) return { cue, source: cur, takes, chain };
    cur = CUES[cur].fallback;
  }
  return { cue, source: null, takes: [], chain };
}

/** One line per cue: what it will really play. Used by tools/audio02/coverage.ts. */
export function coverageReport(inv: Inventory, pins: Pins = {}): string {
  const lines: string[] = [];
  let silent = 0;
  let fallback = 0;
  for (const cue of CUE_IDS) {
    const r = resolveCue(cue, inv, pins);
    const tag = !r.source ? 'SILENT  ' : r.source !== cue ? 'FALLBACK' : 'OK      ';
    if (!r.source) silent++;
    else if (r.source !== cue) fallback++;
    const via = r.source && r.source !== cue ? ` (via ${r.source})` : '';
    lines.push(`${tag} ${cue.padEnd(16)} ${r.takes.length} take(s)${via}: ${r.takes.join(', ')}`);
  }
  lines.unshift(`Cue coverage: ${CUE_IDS.length - silent - fallback} own, ${fallback} fallback, ${silent} silent`);
  return lines.join('\n');
}
