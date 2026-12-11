/**
 * AUDIO-02 Batch 2 — gameplay → sound router.
 *
 * WHY AN EVENT CONTRACT: gameplay, combat and Meshy/model code are out of the
 * audio scope. Instead of editing them, the game EMITS plain events and audio
 * listens. Audio never changes gameplay state and never sends network
 * messages, so gameplay, controls, AI, physics and multiplayer stay as they are.
 *
 *   const router = new GameAudioRouter(sfx, buses);
 *   router.handle({ type: 'hit', pos, eventId: ev.id, heavy: ev.damage > 30 });
 *
 * Multiplayer: pass the replicated event id as `eventId` for anything another
 * client can also emit (hits, blocks, chops), so a server echo of your own
 * predicted hit doesn't play twice.
 */
import type { AudioBuses } from './audioBuses.ts';
import type { SfxPlayer, PlayResult } from './sfxPlayer.ts';
import type { CueId } from './sfxCatalog.ts';
import type { Vec3 } from './types.ts';

interface Base {
  pos?: Vec3;
  sourceId?: string;
  eventId?: string;
}

export type GameAudioEvent =
  | (Base & { type: 'chop'; felled?: boolean })
  | (Base & { type: 'mine'; broken?: boolean })
  | (Base & { type: 'pickup' })
  | (Base & { type: 'craft'; stage: 'work' | 'complete' | 'fail'; station?: 'workbench' | 'anvil' | 'forge' | 'sawhorse' | string })
  | (Base & { type: 'swing' })
  | (Base & { type: 'hit'; heavy?: boolean })
  | (Base & { type: 'block' })
  | (Base & { type: 'ui'; kind: 'click' | 'confirm' | 'deny' })
  | (Base & { type: 'bossRoar'; duckSeconds?: number });

export function cuesForEvent(ev: GameAudioEvent): CueId[] {
  switch (ev.type) {
    case 'chop':
      return ev.felled ? ['gather.chop', 'gather.fell'] : ['gather.chop'];
    case 'mine':
      return ev.broken ? ['gather.mine', 'gather.break'] : ['gather.mine'];
    case 'pickup':
      return ['gather.pickup'];
    case 'craft':
      if (ev.stage === 'complete') return ['craft.complete'];
      if (ev.stage === 'fail') return ['craft.fail'];
      return [/saw|wood|bench|carp/i.test(ev.station ?? '') ? 'craft.saw' : 'craft.hammer'];
    case 'swing':
      return ['combat.swing'];
    case 'hit':
      return [ev.heavy ? 'combat.hitHeavy' : 'combat.hit'];
    case 'block':
      return ['combat.block'];
    case 'ui':
      return [`ui.${ev.kind}` as CueId];
    case 'bossRoar':
      return [];
  }
}

export class GameAudioRouter {
  private readonly sfx: Pick<SfxPlayer, 'play'>;
  private readonly buses?: Pick<AudioBuses, 'duckFor'>;

  constructor(sfx: Pick<SfxPlayer, 'play'>, buses?: Pick<AudioBuses, 'duckFor'>) {
    this.sfx = sfx;
    this.buses = buses;
  }

  handle(ev: GameAudioEvent): PlayResult[] {
    if (ev.type === 'bossRoar') {
      this.buses?.duckFor('music', ev.duckSeconds ?? 2.5, { depth: 0.3 });
      this.buses?.duckFor('ambience', ev.duckSeconds ?? 2.5, { depth: 0.4 });
      return [];
    }
    return cuesForEvent(ev).map((cue, i) =>
      this.sfx.play(cue, {
        pos: ev.pos,
        sourceId: ev.sourceId,
        // second cue of a pair (e.g. tree fall) gets its own id so de-dupe doesn't eat it
        eventId: ev.eventId === undefined ? undefined : i === 0 ? ev.eventId : `${ev.eventId}#${i}`,
      }),
    );
  }
}
