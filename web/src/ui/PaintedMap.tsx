import { useLayoutEffect, useRef, useState } from "react";
import type { Chart, ChartMark } from "../game/data/chart";
import { CAVE_TIERS } from "../game/data/caves";
import { CaveSketch } from "./CaveSketch";
import { exploredProgress, unseenCaveLabel } from "./exploredProgress";
import { mapLegendCount } from "./mapLegendCount";
import { mapPoint, paintMap } from "./mapPaint";

type Kind = ChartMark["k"] | "me";
const labels: Record<Kind, string> = {
  me: "You", goal: "Objective", way: "Way on", npc: "Person", shop: "Shop", shrine: "Shrine found", ally: "Companion", place: "Place", cave: "Cave",
};
const rank: Record<Kind, number> = { me: 0, goal: 1, way: 2, cave: 3, shrine: 4, place: 5, shop: 6, npc: 7, ally: 8 };
const order = (Object.keys(rank) as Kind[]).sort((a, b) => rank[a] - rank[b]);
const symbol: Record<Kind, React.ReactNode> = {
  me: <path d="m8 2 5 11-5-2-5 2Z" fill="currentColor" />,
  goal: <><path d="m8 1 6 7-6 7-6-7Z" /><path d="m8 5 2.5 3L8 11 5.5 8Z" fill="currentColor" /></>,
  way: <path d="M3 14V8a5 5 0 0 1 10 0v6M1.5 14h13M5.7 14V8a2.3 2.3 0 0 1 4.6 0v6" />,
  place: <path d="m2 13 4-9 3 6 2-3 3 6Z" />,
  shrine: <path d="M8 2c1 3.5 3.7 4.4 3.7 7a3.7 3.7 0 0 1-7.4 0C4.3 7 6 6 8 2ZM3 14h10" />,
  npc: <><circle cx="8" cy="5" r="2.4" /><path d="M3.4 14v-1.5a4.6 4.6 0 0 1 9.2 0V14Z" /></>,
  shop: <path d="M3 7.5V14h10V7.5M6 14v-3.7h4V14M2 7.5l1.5-4.3h9L14 7.5ZM6.5 3.2 6 7.5m3.5-4.3.5 4.3" />,
  cave: <><path d="M1.5 14 5 5.5l2 2L9.5 3l5 11Z" /><path d="M6 14a2 2.6 0 0 1 4 0" fill="currentColor" /></>,
  ally: <><circle cx="5.5" cy="5.5" r="2" /><path d="M2 13v-1a3.5 3.5 0 0 1 7 0v1Zm8-9.5a2 2 0 0 1 0 4m1.4 1.2a3.5 3.5 0 0 1 2.6 3.4v.9h-2.5" /></>,
};

function Seal({ kind, yaw }: { kind: Kind; yaw?: number }) {
  return <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" style={yaw ? { transform: `rotate(${yaw}rad)` } : undefined}>{symbol[kind]}</svg>;
}

function layOut(c: Chart, size: { w: number; h: number; dpr: number }) {
  const marks: (ChartMark | (Chart["me"] & { k: "me"; label: string; tier?: undefined }))[] = [{ ...c.me, k: "me" as const, label: "Your position" }, ...c.marks];
  const used: { x: number; y: number }[] = [];
  const totals = new Map<string, number>();
  return marks.sort((a, b) => rank[a.k] - rank[b.k]).map((mark) => {
    const [ax, ay] = mapPoint(c.zone, size, mark.x, mark.z);
    let x = ax;
    let y = ay;
    const overlaps = (px: number, py: number) => used.some((p) => (p.x - px) ** 2 + (p.y - py) ** 2 < 36 ** 2);
    if (overlaps(x, y)) {
      for (let n = 1; n <= 64; n++) {
        const r = 14 * Math.sqrt(n);
        const tx = ax + r * Math.cos(n * 2.4);
        const ty = ay + r * Math.sin(n * 2.4);
        if (tx < 21 || ty < 21 || tx > size.w - 21 || ty > size.h - 21 || overlaps(tx, ty)) continue;
        x = tx;
        y = ty;
        break;
      }
    }
    used.push({ x, y });
    const key = `${mark.k}:${mark.label}`;
    const run = (totals.get(key) ?? 0) + 1;
    totals.set(key, run);
    return { ...mark, id: `${key}:${run}`, ax, ay, x, y };
  });
}

export function PaintedMap({ chart }: { chart: Chart }) {
  const field = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [{ w, h, dpr }, setSize] = useState({ w: 0, h: 0, dpr: 1 });
  const [hover, setHover] = useState<string>();
  const [focus, setFocus] = useState<string>();
  const [selection, setSelection] = useState<string>();
  const { zone, survey, name, marks, explored, goalElsewhere, alliesElsewhere, lands, me } = chart;
  const { caves } = chart;
  const progress = exploredProgress(explored);

  useLayoutEffect(() => {
    const node = field.current!;
    const measure = () => {
      const next = { w: node.clientWidth, h: node.clientHeight, dpr: Math.min(window.devicePixelRatio || 1, 2) };
      setSize((prev) => prev.w === next.w && prev.h === next.h && prev.dpr === next.dpr ? prev : next);
    };
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(node);
    window.addEventListener("resize", measure);
    return () => { resize.disconnect(); window.removeEventListener("resize", measure); };
  }, []);

  useLayoutEffect(() => {
    if (w && h && canvas.current) paintMap(canvas.current, zone, survey, { w, h, dpr });
  }, [zone, survey, w, h, dpr]);

  const pins = w && h ? layOut(chart, { w, h, dpr }) : [];
  const inspected = pins.find((pin) => pin.id === (hover ?? focus ?? selection));
  let goal: ChartMark | undefined;
  const present = new Set<Kind>();
  const counts = new Map<Kind, number>();
  const notes: string[] = [];
  for (const m of marks) {
    if (m.k === "goal" && !goal) goal = m;
    present.add(m.k);
    counts.set(m.k, (counts.get(m.k) ?? 0) + 1);
    notes.push(`${labels[m.k]}: ${m.label}`);
  }
  counts.set("me", 1);
  const kinds = order.filter((k) => k === "me" || present.has(k));
  return (
    <section className="vm-chart" aria-label="Survey chart">
      <div className="vm-chart-caption">
        <h3 className="vm-chart-name">{name}</h3>
        <span className="vm-chart-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.now} aria-valuetext={progress.text}>{explored}% explored</span>
      </div>
      <div className="vm-chart-field" ref={field}>
        <canvas ref={canvas} className="vm-chart-cv" role="img" aria-label={`Map of ${name}. You are marked with an arrow. ${notes.join(". ")}`} />
        <svg className="vm-chart-leaders" aria-hidden="true">
          {pins.filter((p) => p.ax !== p.x || p.ay !== p.y).map((p) => <line key={p.id} x1={p.ax} y1={p.ay} x2={p.x} y2={p.y} />)}
        </svg>
        {pins.map((pin) => (
          <button key={pin.id} type="button" className={`vm-chart-pin ${pin.k}`}
            style={{ left: pin.x, top: pin.y, ...(pin.tier ? { "--pin-ground": CAVE_TIERS[pin.tier].color } as React.CSSProperties : null) }} aria-label={`${labels[pin.k]}: ${pin.label}`}
            aria-pressed={selection === pin.id}
            onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(pin.id); }}
            onPointerLeave={() => setHover(undefined)}
            onFocus={() => setFocus(pin.id)} onBlur={() => setFocus(undefined)}
            onClick={() => setSelection((old) => old === pin.id ? undefined : pin.id)}>
            <i><Seal kind={pin.k} yaw={pin.k === "me" ? me.yaw : undefined} /></i>
          </button>
        ))}
      </div>
      <div className="vm-chart-inspect">
        {inspected ? <><b>{labels[inspected.k]}</b><span>{inspected.label}</span></>
          : <><b>Survey notes</b><span>Hover, tap, or focus a pin to inspect it.</span></>}
      </div>
      <div className="vm-chart-key" role="group" aria-label="Map legend">
        {kinds.map((k) => <span key={k}><i className={k}><Seal kind={k} /></i>{mapLegendCount(labels[k], counts.get(k) ?? 0)}</span>)}
      </div>
      {goal && <p className="vm-chart-note"><b>Objective:</b> {goal.label}</p>}
      {goalElsewhere && <p className="vm-chart-note"><b>Objective:</b> in {goalElsewhere}</p>}
      {alliesElsewhere.map((a) => <p className="vm-chart-note" key={a.name}><b>{a.name}:</b> in {a.land}</p>)}
      {caves.length > 0 && (
        <div className="vm-caves" aria-label="Cave journal">
          <b>Caves found</b>
          <ul>
            {caves.map((c) => (
              <li key={c.id} data-cave={c.id} className={`${c.here ? "here" : ""} ${c.entered ? "" : "unseen"}`} aria-label={unseenCaveLabel(c.name, c.land, c.entered)}>
                <span className="vm-cave-name">{c.name}</span>
                <span className="vm-cave-land">{c.land}</span>
                <span className="vm-cave-tier" style={{ color: CAVE_TIERS[c.tier].color }}
                  aria-label={`${CAVE_TIERS[c.tier].name}, danger ${c.skulls} of 5`}>{CAVE_TIERS[c.tier].name} {"◆".repeat(c.skulls)}</span>
                <span className="vm-cave-level">{c.level}</span>
              </li>
            ))}
          </ul>
          {caves.flatMap((c) => c.sketches).map((s) => <CaveSketch key={s.id} sketch={s} />)}
        </div>
      )}
      <ol className="vm-lands" aria-label="Lands">
        {lands.map((l) => (
          <li key={l.id} data-zone={l.id} className={`${l.here ? "here" : ""} ${l.visited ? "" : "unseen"}`} aria-current={l.here ? "location" : undefined}>
            {l.visited ? l.name : "Not yet reached"}
          </li>
        ))}
      </ol>
    </section>
  );
}
