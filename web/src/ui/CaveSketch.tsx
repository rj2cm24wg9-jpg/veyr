import type { CaveSketch as Sketch } from "../game/data/caveSketch";
import "./CaveSketch.css";

/** One glowcap in ink, its foot at (x, y), `h` tall: a warm wash first, then the line over it. */
function Cap({ x, y, h }: { x: number; y: number; h: number }) {
  const w = h * 0.52, top = y - h, rim = y - h * 0.62;
  return (
    <g>
      <path d={`M${x - w} ${rim}Q${x - w * 0.8} ${top} ${x} ${top}T${x + w} ${rim}Q${x} ${rim + h * 0.13} ${x - w} ${rim}Z`} fill="#d98a2b" fillOpacity="0.6" />
      <path d={`M${x - h * 0.07} ${rim + h * 0.05}Q${x - h * 0.03} ${y - h * 0.2} ${x - h * 0.1} ${y}M${x + h * 0.07} ${rim + h * 0.05}Q${x + h * 0.04} ${y - h * 0.2} ${x + h * 0.11} ${y}`} />
      <path d={`M${x + w} ${rim}Q${x + w * 0.8} ${top - 1} ${x} ${top}T${x - w} ${rim}Q${x} ${rim + h * 0.13} ${x + w + 1} ${rim - 1}`} />
      <path d={[-0.6, -0.3, 0, 0.3, 0.6].map((k) => `M${x + w * k} ${rim + h * 0.055 * (1 - k * k)}L${x + w * k * 0.35} ${rim - h * 0.02}`).join("")} strokeWidth="0.6" />
      <path d={`M${x + w * 0.35} ${top + h * 0.12}l${w * 0.24} ${h * 0.1}M${x + w * 0.3} ${top + h * 0.17}l${w * 0.36} ${h * 0.14}`} strokeWidth="0.6" />
    </g>
  );
}

/** A page of the cave journal: the delver's own drawing of a sight, and a line under it. */
export function CaveSketch({ sketch }: { sketch: Sketch }) {
  return (
    <figure className="vm-sketch" data-sketch={sketch.id}>
      <svg viewBox="0 0 200 116" fill="none" stroke="#3a2a1c" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round"
        role="img" aria-label={`A sketch of ${sketch.title}: tall glowing caps round a pool, and stone dripping into it`}>
        <ellipse cx="96" cy="70" rx="92" ry="44" fill="#e2a044" fillOpacity="0.2" stroke="none" />
        <path d="M4 40Q14 12 44 9T104 6T166 11T196 42M7 44Q4 70 9 92M194 46Q197 72 190 94" />
        <path d="M78 7Q83 24 86 44Q89 24 95 7M99 6Q101 16 104 27Q107 16 111 7M60 8Q62 16 64 23Q67 15 70 8M126 8Q129 20 132 31Q135 18 140 9M150 9l4 13 4-12" />
        <path d="M88 9Q88 24 87 36M133 10v12M104 9v9M20 26l7 5M176 24l-6 7M14 56l5 2M187 62l-6 2" strokeWidth="0.6" />
        <path d="M86 51q-2.6 4.4 0 5.4q2.6-1 0-5.4ZM86 66v4M132 40q-2 3.4 0 4.2q2-0.8 0-4.2Z" fill="#5c8f93" fillOpacity="0.7" strokeWidth="0.8" />
        <ellipse cx="87" cy="90" rx="35" ry="10" fill="#5c8f93" fillOpacity="0.35" />
        <path d="M74 89.5a13 3.6 0 0 0 25 .5M66 90a21 6 0 0 0 40 2M83 86.5a5 1.4 0 0 1 7 0" strokeWidth="0.7" />
        <Cap x={36} y={97} h={62} /><Cap x={151} y={99} h={54} /><Cap x={172} y={101} h={30} /><Cap x={59} y={101} h={22} /><Cap x={16} y={102} h={26} /><Cap x={129} y={103} h={17} />
        <path d="M6 102Q30 97 52 102T110 104T194 101M22 107l14-1M70 109l22 1M140 108l18-1" strokeWidth="0.8" />
      </svg>
      <figcaption><b>{sketch.title}</b><span>{sketch.note}</span></figcaption>
    </figure>
  );
}
