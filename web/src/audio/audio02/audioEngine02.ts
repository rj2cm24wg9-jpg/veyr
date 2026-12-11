/**
 * AUDIO-02 — one-call setup: buses + spatial + music director on one context.
 *
 *   import { createAudioEngine02 } from './audio/audio02.ts';
 *   import { veyrmarchMusicConfig } from './audio/audio02/veyrmarchMusic.config.ts';
 *
 *   const audio = createAudioEngine02({ music: veyrmarchMusicConfig() });
 *   audio.installUnlock(window);              // resumes on first click/key/touch
 *   // each frame:
 *   audio.spatial.setListener(camPos, camFwd);
 *   audio.music.update({ biome, timeOfDay, weather, combat, boss });
 *   // settings menu:
 *   audio.buses.setVolume('music', slider);
 *
 * If the existing AUDIO-01 manager already owns an AudioContext, pass it as
 * `ctx` so there is only ONE context (browsers limit them).
 */
import { AudioBuses } from './audioBuses.ts';
import { MusicDirector, type MusicDirectorConfig, type StreamFactory } from './musicDirector.ts';
import { SpatialAudio, type SpatialOptions } from './spatialAudio.ts';
import type { ContextLike, StorageLike } from './types.ts';

export interface AudioEngine02Options {
  ctx?: ContextLike;
  music: MusicDirectorConfig;
  spatial?: SpatialOptions;
  storage?: StorageLike | null;
  createStream?: StreamFactory;
}

export interface AudioEngine02 {
  readonly ctx: ContextLike;
  readonly buses: AudioBuses;
  readonly spatial: SpatialAudio;
  readonly music: MusicDirector;
  unlock(): Promise<void>;
  installUnlock(target: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>): () => void;
  dispose(): void;
}

const safeLocalStorage = (): StorageLike | null => {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
};

export function createAudioEngine02(opts: AudioEngine02Options): AudioEngine02 {
  const ctx: ContextLike =
    opts.ctx ??
    (new (globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)() as unknown as ContextLike);
  const buses = new AudioBuses(ctx, {
    storage: opts.storage === undefined ? safeLocalStorage() : opts.storage,
  });
  const spatial = new SpatialAudio(ctx, buses.input('sfx'), opts.spatial);
  const music = new MusicDirector(opts.music, {
    ctx,
    musicOut: buses.input('music'),
    ambienceOut: buses.input('ambience'),
    createStream: opts.createStream,
  });

  const unlock = async () => {
    if (ctx.state !== 'running') {
      try {
        await ctx.resume();
      } catch {
        /* still locked; next gesture retries */
      }
    }
  };

  const installUnlock: AudioEngine02['installUnlock'] = (target) => {
    const events = ['pointerdown', 'keydown', 'touchend'];
    const handler = () => {
      void unlock().then(() => {
        if (ctx.state === 'running') events.forEach((e) => target.removeEventListener(e, handler));
      });
    };
    events.forEach((e) => target.addEventListener(e, handler));
    return () => events.forEach((e) => target.removeEventListener(e, handler));
  };

  return {
    ctx,
    buses,
    spatial,
    music,
    unlock,
    installUnlock,
    dispose: () => {
      music.dispose();
      spatial.stopAll();
    },
  };
}
