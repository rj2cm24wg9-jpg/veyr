/**
 * Compile-time only (not a test): proves the real DOM Web Audio types fit the
 * AUDIO-02 structural types. Checked by `tsc --noEmit` with lib "dom".
 */
import type { BufferSourceLike, ContextLike, GainLike, PannerLike } from '../types.ts';

declare const ctx: AudioContext;
export const _ctx: ContextLike = ctx;
export const _gain: GainLike = ctx.createGain();
export const _panner: PannerLike = ctx.createPanner();
export const _src: BufferSourceLike = ctx.createBufferSource();
