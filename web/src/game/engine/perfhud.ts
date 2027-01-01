import { diagFlag } from "./diag.ts";
import { tagOf, type DrawRow } from "./tag.ts";
import type * as THREE from "three";

export interface PerfSample {
  t: number;
  fps: number;
  p50: number;
  p95: number;
  p99: number;
  calls: number;
  tris: number;
  geos: number;
  tex: number;
  progs: number;
  heapMB: number | null;
  tier: string;
  /** calls and triangles of each render pass of the last frame; empty until the pass counter is on */
  passes: Record<string, PassCount>;
}

export interface PassCount {
  calls: number;
  tris: number;
}

/** The q-th percentile of a list (nearest rank on the sorted values, upper index); 0 for an empty list. */
export function percentile(values: ArrayLike<number>, q: number): number {
  const a = Array.from(values).sort((x, y) => x - y);
  return a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : 0;
}

type Pass = { render: (...a: never[]) => void };

/**
 * Counts draw calls and triangles per render pass (Docs/perf/README.md §3). While on, `renderer.info` no longer
 * resets on every `renderer.render`: `begin()` resets it once a frame, and each render call is filed under a label:
 * `main` (the scene, less its shadow pass), `shadow`, `post:<n>:<pass>` for each composer pass, `ui`, `other`.
 * Off, nothing is wrapped and the renderer behaves as three.js ships it.
 */
export function createPassCounter(renderer: THREE.WebGLRenderer, mainScene: THREE.Object3D, composerPasses: () => [string, object][] = () => []) {
  let on = false;
  let cur: Record<string, PassCount> = {};
  let last: Record<string, PassCount> = {};
  const stack: string[] = [];
  let depth = 0;
  let shadowC = 0;
  let shadowT = 0;
  const info = renderer.info;
  const add = (label: string, calls: number, tris: number) => {
    const p = (cur[label] ??= { calls: 0, tris: 0 });
    p.calls += calls;
    p.tris += tris;
  };
  let inShadow = false;
  let armed = false;
  let capture: DrawRow[] | null = null;
  let captured: (DrawRow & { name: string; inst: number })[] = [];
  const seen = new Map<THREE.BufferGeometry, string>();
  const origDirect = renderer.renderBufferDirect;
  const origRender = renderer.render;
  const origShadow = renderer.shadowMap.render;
  const wrapped = new Map<Pass, Pass["render"]>();
  const wrapPasses = () => {
    composerPasses().forEach(([name, o], i) => {
      const pass = o as Pass;
      if (wrapped.has(pass)) return;
      const orig = pass.render;
      wrapped.set(pass, orig);
      const label = `post:${i}:${name}`;
      pass.render = function (this: Pass, ...a: never[]) {
        stack.push(label);
        try {
          orig.apply(this, a);
        } finally {
          stack.pop();
        }
      };
    });
  };
  return {
    get on() {
      return on;
    },
    set(v: boolean) {
      if (v === on) return;
      on = v;
      info.autoReset = !v;
      if (v) {
        renderer.render = function (this: THREE.WebGLRenderer, scene: THREE.Object3D, camera: THREE.Camera) {
          const c0 = info.render.calls;
          const t0 = info.render.triangles;
          const sc0 = shadowC;
          const st0 = shadowT;
          depth++;
          try {
            origRender.call(this, scene, camera);
          } finally {
            depth--;
          }
          if (depth) return; // a render made inside another is already inside the outer one's difference
          const sc = shadowC - sc0;
          const st = shadowT - st0;
          add(stack[stack.length - 1] ?? (scene === mainScene ? "main" : "other"), info.render.calls - c0 - sc, info.render.triangles - t0 - st);
        };
        renderer.shadowMap.render = function (this: THREE.WebGLRenderer["shadowMap"], ...a: Parameters<typeof origShadow>) {
          const c0 = info.render.calls;
          const t0 = info.render.triangles;
          inShadow = true;
          try {
            origShadow.apply(this, a);
          } finally {
            inShadow = false;
          }
          shadowC += info.render.calls - c0;
          shadowT += info.render.triangles - t0;
          add("shadow", info.render.calls - c0, info.render.triangles - t0);
        };
        wrapPasses();
        // one counted draw per object and material group: the row the attribution report is built from
        renderer.renderBufferDirect = function (this: THREE.WebGLRenderer, ...a: Parameters<typeof origDirect>) {
          if (!seen.has(a[2])) seen.set(a[2], `${tagOf(a[4]).owner}/${a[4].name || a[4].parent?.name || a[4].parent?.parent?.name || ""}>${a[2].type}/${a[2].attributes.position?.count ?? 0}`);
          if (!capture) return origDirect.apply(this, a);
          const c0 = info.render.calls;
          const t0 = info.render.triangles;
          origDirect.apply(this, a);
          const o = a[4];
          const { cat, owner } = tagOf(o);
          let name = o.name;
          for (let q = o.parent; !name && q; q = q.parent) name = q.name && `${q.name}>${a[2].type}/${a[3].type}`;
          const row = {
            pass: inShadow ? "shadow" : (stack[stack.length - 1] ?? "main"),
            cat: cat ?? (stack.length && !inShadow ? "post" : null),
            owner: owner ?? (stack.length && !inShadow ? "shared" : null),
            calls: info.render.calls - c0,
            tris: info.render.triangles - t0,
            name: name || a[2].type,
            inst: (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh).count : 1,
          };
          capture.push(row);
        };
      } else {
        renderer.renderBufferDirect = origDirect;
        renderer.render = origRender;
        renderer.shadowMap.render = origShadow;
        for (const [pass, orig] of wrapped) pass.render = orig;
        wrapped.clear();
        cur = {};
        last = {};
      }
    },
    /** once per frame, before anything is drawn */
    begin() {
      if (!on) return;
      info.reset();
      cur = { main: { calls: 0, tris: 0 }, shadow: { calls: 0, tris: 0 }, ui: { calls: 0, tris: 0 } };
      capture = armed ? [] : null;
    },
    /** record every draw of the frames that follow (the benchmark's attribution); off, the overlay pays nothing for it */
    arm(v: boolean) {
      armed = v;
    },
    /** once per frame, after everything is drawn */
    end() {
      if (!on) return;
      last = cur;
      captured = (capture ?? []) as typeof captured;
      capture = null;
    },
    /** every draw of the last finished frame: its pass, the category and owner tag of the object drawn, calls and triangles */
    draws: () => captured.slice(),
    /** every geometry drawn since the counter was armed (owner/name>type/vertices), for finding what a run left on the GPU */
    geometriesDrawn: () => [...seen.values()].sort(),
    /** the last finished frame, by pass */
    passes: (): Record<string, PassCount> => JSON.parse(JSON.stringify(last)),
  };
}

const KEY = "veyrmarch.perfhud";

/** Frame-time percentiles and renderer counts, shown as an overlay and recordable to a JSON file. */
export function createPerfHud(renderer: THREE.WebGLRenderer, tier: () => string, passes: () => Record<string, PassCount> = () => ({}), more: (s: PerfSample) => string = () => "") {
  const ms = new Float32Array(240);
  let n = 0;
  let head = 0;
  let acc = 0;
  let el: HTMLPreElement | null = null;
  let on = false;
  const downgrades: { t: number; from: string; to: string }[] = [];
  let rec: { until: number; next: number; samples: PerfSample[]; done: (s: PerfSample[]) => void } | null = null;

  const sample = (): PerfSample => {
    const a = Array.from(ms.subarray(0, n));
    const at = (q: number) => +percentile(a, q).toFixed(2);
    const mean = a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
    const heap = (performance as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize;
    const i = renderer.info;
    return {
      t: Math.round(performance.now()),
      fps: mean ? +(1000 / mean).toFixed(1) : 0,
      p50: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      calls: i.render.calls,
      tris: i.render.triangles,
      geos: i.memory.geometries,
      tex: i.memory.textures,
      progs: i.programs?.length ?? 0,
      heapMB: heap ? +(heap / 1048576).toFixed(1) : null,
      tier: tier(),
      passes: passes(),
    };
  };

  const set = (v: boolean, remember = true) => {
    on = v;
    if (remember) localStorage.setItem(KEY, v ? "1" : "0");
    if (v && !el) {
      el = document.createElement("pre");
      el.className = "vm-perfhud";
      // read from a sofa: the 11 px of a desk screen cannot be
      // On a television it sits along the foot, clear of the health and stamina bars at the top
      if (document.documentElement.dataset.platform === "xbox") Object.assign(el.style, { fontSize: "1.5vh", top: "auto", bottom: "calc(var(--sab) + 4px)" });
      document.body.appendChild(el);
    } else if (!v && el) {
      el.remove();
      el = null;
    }
  };
  const asked = diagFlag(globalThis.location?.search ?? "");
  // asked for in the address, it is for this visit: the overlay costs time in every frame, and the switch in Settings is what lasts
  if (asked !== null) set(asked, !asked);
  else if (localStorage.getItem(KEY) === "1") set(true);

  return {
    get on() {
      return on;
    },
    set: (v: boolean) => set(v),
    sample,
    downgrades: () => downgrades.slice(),
    downgrade(from: string, to: string) {
      downgrades.push({ t: Math.round(performance.now()), from, to });
    },
    /** call once per rendered frame with the real time since the last one, in seconds */
    frame(real: number) {
      ms[head] = real * 1000;
      head = (head + 1) % ms.length;
      if (n < ms.length) n++;
      acc += real;
      if (acc < 0.5 && !(rec && performance.now() >= rec.next)) return;
      const s = sample();
      if (acc >= 0.5) {
        acc = 0;
        if (el)
          el.textContent =
            `${s.fps} fps  ${s.tier}\n` +
            `frame ${s.p50} / ${s.p95} / ${s.p99} ms\n` +
            `calls ${s.calls}  tris ${s.tris}\n` +
            Object.entries(s.passes)
              .filter(([k, p]) => p.calls || k === "main")
              .map(([k, p]) => ` ${k.replace(/^post:\d+:/, "post:")} ${p.calls} / ${p.tris}\n`)
              .join("") +
            `tex ${s.tex}  geo ${s.geos}  prog ${s.progs}` +
            (s.heapMB === null ? "" : `\nheap ${s.heapMB} MB`) +
            (downgrades.length ? `\nstepped down ${downgrades.length}×` : "") +
            more(s);
      }
      if (rec && s.t >= rec.next) {
        rec.samples.push(s);
        rec.next += 1000;
        if (s.t >= rec.until) {
          const r = rec;
          rec = null;
          r.done(r.samples);
        }
      }
    },
    /** one sample a second for `seconds`, then a JSON download; resolves with the same object */
    log(seconds = 60, download = true) {
      return new Promise<{ ua: string; dpr: number; size: [number, number]; downgrades: typeof downgrades; samples: PerfSample[] }>((resolve) => {
        const t = performance.now();
        rec = {
          until: t + seconds * 1000,
          next: t + 1000,
          samples: [],
          done: (samples) => {
            const c = renderer.domElement;
            const out = { ua: navigator.userAgent, dpr: renderer.getPixelRatio(), size: [c.width, c.height] as [number, number], downgrades: downgrades.slice(), samples };
            if (download) {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 1)], { type: "application/json" }));
              a.download = `veyrmarch-perf-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 10000);
            }
            resolve(out);
          },
        };
      });
    },
    dispose() {
      el?.remove();
      el = null;
    },
  };
}
