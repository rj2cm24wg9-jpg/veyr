/**
 * AUDIO-02 Batch 2 — footstep driver.
 *
 * Footsteps are driven by DISTANCE TRAVELLED, not by a timer or by animation
 * events, so they stay in step at any speed and work for remote players with
 * nothing extra on the network: each client runs the driver on the positions
 * it already receives.
 *
 *   const feet = new FootstepDriver(sfx);
 *   // per frame, per character (local player AND visible remote players):
 *   feet.update(id, { position, grounded, surface: surfaceFromHint(terrainMaterialName) });
 *   feet.forget(id);   // when a character despawns
 *
 * - Stride grows with speed (walk ≈ 0.8 m, sprint ≈ 1.25 m), so cadence
 *   rises naturally and volume scales up for running.
 * - Landing after ≥ 0.25 s airborne plays a `land.<surface>` hit.
 * - A jump of > 4 m in one frame (teleport, respawn, net correction) resets
 *   the stride instead of firing a burst of steps.
 */
import type { SurfaceId } from './sfxCatalog.ts';
import type { SfxPlayer } from './sfxPlayer.ts';
import type { Vec3 } from './types.ts';

export interface FootstepInput {
  position: Vec3;
  grounded: boolean;
  surface: SurfaceId;
  /** e.g. 0.4 while sneaking. */
  loudness?: number;
}

export interface FootstepOptions {
  walkSpeed?: number;
  runSpeed?: number;
  walkStride?: number;
  runStride?: number;
  minAirTimeForLand?: number;
  teleportDistance?: number;
  /** Seconds clock. Default performance.now()/1000. */
  now?(): number;
}

interface State {
  last: Vec3;
  lastT: number;
  travelled: number;
  airborneSince: number | null;
  stepIndex: number;
}

const DEF: Required<Omit<FootstepOptions, 'now'>> = {
  walkSpeed: 1.6,
  runSpeed: 5.5,
  walkStride: 0.8,
  runStride: 1.25,
  minAirTimeForLand: 0.25,
  teleportDistance: 4,
};

const SURFACE_WORDS: [SurfaceId, RegExp][] = [
  ['water', /water|shallow|river|stream|puddle|swamp/i],
  ['snow', /snow|ice|frost/i],
  ['sand', /sand|beach|desert|dune/i],
  ['wood', /wood|plank|bridge|deck|floorboard|timber|boat/i],
  ['stone', /stone|rock|cobble|cave|castle|brick|mountain|cliff|ruin|tile/i],
  ['grass', /grass|meadow|forest|field|moss|leaf|leaves|lawn/i],
  ['dirt', /dirt|mud|path|soil|road|earth|gravel|farm/i],
];

/** Map any terrain/material/biome name the game has to a surface. Default dirt. */
export function surfaceFromHint(hint: string | undefined | null): SurfaceId {
  if (!hint) return 'dirt';
  for (const [s, r] of SURFACE_WORDS) if (r.test(hint)) return s;
  return 'dirt';
}

export class FootstepDriver {
  private readonly o: Required<Omit<FootstepOptions, 'now'>>;
  private readonly now: () => number;
  private readonly states = new Map<string, State>();

  private readonly sfx: Pick<SfxPlayer, 'play'>;

  constructor(sfx: Pick<SfxPlayer, 'play'>, opts: FootstepOptions = {}) {
    this.sfx = sfx;
    this.o = { ...DEF, ...opts };
    this.now = opts.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000);
  }

  /** Stride length at a given horizontal speed (m/s). */
  strideAt(speed: number): number {
    const { walkSpeed, runSpeed, walkStride, runStride } = this.o;
    const t = Math.min(1, Math.max(0, (speed - walkSpeed) / (runSpeed - walkSpeed)));
    return walkStride + (runStride - walkStride) * t;
  }

  update(id: string, input: FootstepInput): void {
    const t = this.now();
    const s = this.states.get(id);
    if (!s) {
      this.states.set(id, {
        last: { ...input.position },
        lastT: t,
        travelled: 0,
        airborneSince: input.grounded ? null : t,
        stepIndex: 0,
      });
      return;
    }

    const dx = input.position.x - s.last.x;
    const dz = input.position.z - s.last.z;
    const horiz = Math.hypot(dx, dz);
    const dt = Math.max(1e-3, t - s.lastT);
    s.last = { ...input.position };
    s.lastT = t;

    if (horiz > this.o.teleportDistance) {
      s.travelled = 0;
      return;
    }

    const loud = input.loudness ?? 1;

    if (!input.grounded) {
      if (s.airborneSince === null) s.airborneSince = t;
      return;
    }

    if (s.airborneSince !== null) {
      const air = t - s.airborneSince;
      s.airborneSince = null;
      if (air >= this.o.minAirTimeForLand) {
        this.sfx.play(`land.${input.surface}`, {
          pos: input.position,
          sourceId: id,
          volume: loud * Math.min(1.2, 0.7 + air * 0.5),
        });
        s.travelled = 0;
        return;
      }
    }

    const speed = horiz / dt;
    s.travelled += horiz;
    const stride = this.strideAt(speed);
    if (s.travelled >= stride) {
      s.travelled -= stride;
      if (s.travelled > stride) s.travelled = 0; // never fire a backlog
      s.stepIndex++;
      const run = Math.min(1, Math.max(0, (speed - this.o.walkSpeed) / (this.o.runSpeed - this.o.walkSpeed)));
      this.sfx.play(`footstep.${input.surface}`, {
        pos: input.position,
        sourceId: id,
        volume: loud * (0.7 + 0.45 * run),
        // tiny left/right difference so alternate feet don't sound identical
        pitch: s.stepIndex % 2 === 0 ? 0.25 : -0.25,
      });
    }
  }

  forget(id: string): void {
    this.states.delete(id);
  }

  trackedCount(): number {
    return this.states.size;
  }
}
