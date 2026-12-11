/** Test-only fake Web Audio graph. Records automation calls; no sound. */
import type { BufferSourceLike, ContextLike, GainLike, ListenerLike, NodeLike, PannerLike, ParamLike } from '../types.ts';
import type { StreamFactory, StreamLike } from '../musicDirector.ts';

export type ParamCall =
  | ['set', number, number]
  | ['linear', number, number]
  | ['target', number, number, number]
  | ['curve', Float32Array, number, number]
  | ['cancel', number];

export class FakeParam implements ParamLike {
  calls: ParamCall[] = [];
  value: number;
  constructor(value = 1) {
    this.value = value;
  }
  setValueAtTime(v: number, t: number) {
    this.calls.push(['set', v, t]);
    this.value = v;
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.calls.push(['linear', v, t]);
    this.value = v; // fakes jump to the end value
  }
  setTargetAtTime(v: number, t: number, tc: number) {
    this.calls.push(['target', v, t, tc]);
    this.value = v;
  }
  setValueCurveAtTime(c: Float32Array, t: number, d: number) {
    this.calls.push(['curve', c, t, d]);
    this.value = c[c.length - 1];
  }
  cancelScheduledValues(t: number) {
    this.calls.push(['cancel', t]);
  }
  last(): ParamCall | undefined {
    return this.calls[this.calls.length - 1];
  }
}

export class FakeNode implements NodeLike {
  outputs: unknown[] = [];
  disconnected = 0;
  kind: string;
  constructor(kind: string) {
    this.kind = kind;
  }
  connect(d: unknown) {
    this.outputs.push(d);
    return d;
  }
  disconnect() {
    this.disconnected++;
    this.outputs = [];
  }
}

export class FakeGain extends FakeNode implements GainLike {
  gain = new FakeParam(1);
  constructor() {
    super('gain');
  }
}

export class FakePanner extends FakeNode implements PannerLike {
  panningModel = 'HRTF';
  distanceModel = 'inverse';
  refDistance = 1;
  maxDistance = 10000;
  rolloffFactor = 1;
  positionX = new FakeParam(0);
  positionY = new FakeParam(0);
  positionZ = new FakeParam(0);
  constructor() {
    super('panner');
  }
}

export class FakeSource extends FakeNode implements BufferSourceLike {
  buffer: unknown = null;
  loop = false;
  playbackRate = new FakeParam(1);
  onended: ((ev: unknown) => void) | null = null;
  started: number | null = null;
  stoppedAt: number | null = null;
  constructor() {
    super('source');
  }
  start(t = 0) {
    this.started = t;
  }
  stop(t = 0) {
    this.stoppedAt = t;
  }
  /** Simulate the browser firing `ended`. */
  end() {
    this.onended?.(undefined);
  }
}

export class FakeContext implements ContextLike {
  currentTime = 0;
  state = 'suspended';
  destination = new FakeNode('destination');
  listener: ListenerLike = {
    positionX: new FakeParam(0),
    positionY: new FakeParam(0),
    positionZ: new FakeParam(0),
    forwardX: new FakeParam(0),
    forwardY: new FakeParam(0),
    forwardZ: new FakeParam(-1),
    upX: new FakeParam(0),
    upY: new FakeParam(1),
    upZ: new FakeParam(0),
  };
  gains: FakeGain[] = [];
  panners: FakePanner[] = [];
  sources: FakeSource[] = [];
  async resume() {
    this.state = 'running';
  }
  createGain() {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createPanner() {
    const p = new FakePanner();
    this.panners.push(p);
    return p;
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
}

export class FakeStream implements StreamLike {
  output = new FakeNode('stream');
  playing = false;
  disposed = false;
  url: string;
  loop: boolean;
  constructor(url: string, loop: boolean) {
    this.url = url;
    this.loop = loop;
  }
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  dispose() {
    this.disposed = true;
  }
}

export function fakeStreams(): { factory: StreamFactory; created: FakeStream[] } {
  const created: FakeStream[] = [];
  return {
    created,
    factory: (url, loop) => {
      const s = new FakeStream(url, loop);
      created.push(s);
      return s;
    },
  };
}

/** Manual scheduler so tests control timers. */
export function manualScheduler() {
  let id = 0;
  const jobs = new Map<number, { at: number; fn: () => void }>();
  let now = 0;
  return {
    schedule: (fn: () => void, ms: number) => {
      const h = ++id;
      jobs.set(h, { at: now + ms, fn });
      return h;
    },
    cancel: (h: unknown) => {
      jobs.delete(h as number);
    },
    advance(ms: number) {
      now += ms;
      for (const [h, j] of [...jobs].sort((a, b) => a[1].at - b[1].at)) {
        if (j.at <= now) {
          jobs.delete(h);
          j.fn();
        }
      }
    },
    pending: () => jobs.size,
  };
}

export class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}
