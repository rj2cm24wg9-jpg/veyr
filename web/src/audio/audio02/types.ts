/**
 * AUDIO-02 — minimal structural Web Audio types.
 *
 * These are the subset of the Web Audio API that the AUDIO-02 modules use.
 * A real `AudioContext` satisfies them structurally (checked by
 * `__tests__/typecheck.dom.ts`), and the test fakes satisfy them too, so the
 * modules can be unit-tested in Node without a browser.
 */

export interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): unknown;
  linearRampToValueAtTime(value: number, time: number): unknown;
  setTargetAtTime(target: number, time: number, timeConstant: number): unknown;
  setValueCurveAtTime(values: Float32Array, time: number, duration: number): unknown;
  cancelScheduledValues(time: number): unknown;
}

export interface NodeLike {
  connect(destination: any): unknown;
  disconnect(): void;
}

export interface GainLike extends NodeLike {
  readonly gain: ParamLike;
}

export interface PannerLike extends NodeLike {
  panningModel: string;
  distanceModel: string;
  refDistance: number;
  maxDistance: number;
  rolloffFactor: number;
  readonly positionX: ParamLike;
  readonly positionY: ParamLike;
  readonly positionZ: ParamLike;
}

export interface BufferSourceLike extends NodeLike {
  buffer: any;
  loop: boolean;
  readonly playbackRate: ParamLike;
  onended: ((this: any, ev: any) => any) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface ListenerLike {
  positionX?: ParamLike;
  positionY?: ParamLike;
  positionZ?: ParamLike;
  forwardX?: ParamLike;
  forwardY?: ParamLike;
  forwardZ?: ParamLike;
  upX?: ParamLike;
  upY?: ParamLike;
  upZ?: ParamLike;
  /** Legacy fallback (older Firefox). */
  setPosition?(x: number, y: number, z: number): void;
  setOrientation?(fx: number, fy: number, fz: number, ux: number, uy: number, uz: number): void;
}

export interface ContextLike {
  readonly currentTime: number;
  readonly destination: any;
  readonly listener: ListenerLike;
  readonly state: string;
  resume(): Promise<void>;
  createGain(): GainLike;
  createPanner(): PannerLike;
  createBufferSource(): BufferSourceLike;
  createMediaElementSource?(el: any): NodeLike;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Key/value storage (localStorage-shaped). Always used inside try/catch. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const clamp01 = (v: number): number =>
  Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
