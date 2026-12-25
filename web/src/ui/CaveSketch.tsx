import type { CaveSketch as Sketch } from "../game/data/caveSketch";
import { usePad, usePlatform } from "../input/usePad";
import "./CaveSketch.css";
import { caveSketchPadGuide } from "./caveSketchPadGuide";

/** Sits under the note. The drawing's colours already carry the page. */
const PAD_GUIDE_STYLE: React.CSSProperties = {
  margin: 0,
  fontSize: "var(--fs-caption)",
  lineHeight: 1.4,
};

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

const DRAWINGS: Record<Sketch["id"], { alt: string; lines: React.ReactNode }> = {
  glowcaps: {
    alt: "A sketch of tall glowing caps round a pool, and stone dripping into it",
    lines: (
      <>
        <ellipse cx="96" cy="70" rx="92" ry="44" fill="#e2a044" fillOpacity="0.2" stroke="none" />
        <path d="M4 40Q14 12 44 9T104 6T166 11T196 42M7 44Q4 70 9 92M194 46Q197 72 190 94" />
        <path d="M78 7Q83 24 86 44Q89 24 95 7M99 6Q101 16 104 27Q107 16 111 7M60 8Q62 16 64 23Q67 15 70 8M126 8Q129 20 132 31Q135 18 140 9M150 9l4 13 4-12" />
        <path d="M88 9Q88 24 87 36M133 10v12M104 9v9M20 26l7 5M176 24l-6 7M14 56l5 2M187 62l-6 2" strokeWidth="0.6" />
        <path d="M86 51q-2.6 4.4 0 5.4q2.6-1 0-5.4ZM86 66v4M132 40q-2 3.4 0 4.2q2-0.8 0-4.2Z" fill="#5c8f93" fillOpacity="0.7" strokeWidth="0.8" />
        <ellipse cx="87" cy="90" rx="35" ry="10" fill="#5c8f93" fillOpacity="0.35" />
        <path d="M74 89.5a13 3.6 0 0 0 25 .5M66 90a21 6 0 0 0 40 2M83 86.5a5 1.4 0 0 1 7 0" strokeWidth="0.7" />
        <Cap x={36} y={97} h={62} /><Cap x={151} y={99} h={54} /><Cap x={172} y={101} h={30} /><Cap x={59} y={101} h={22} /><Cap x={16} y={102} h={26} /><Cap x={129} y={103} h={17} />
        <path d="M6 102Q30 97 52 102T110 104T194 101M22 107l14-1M70 109l22 1M140 108l18-1" strokeWidth="0.8" />
      </>
    ),
  },
  rimefall: {
    alt: "A sketch of a curtain of icicles across a cave, long at the sides, with a small figure and a lamp beneath it",
    lines: (
      <>
        <ellipse cx="100" cy="62" rx="94" ry="50" fill="#8fb4c8" fillOpacity="0.28" stroke="none" />
        <circle cx="111" cy="85" r="15" fill="#e2a044" fillOpacity="0.4" stroke="none" />
        <path d="M6 48Q18 12 52 9T148 9T194 48M9 52Q5 76 12 98M191 52Q195 76 188 98" />
        <path d="M18.4 14Q20.9 58 22.0 88Q23.8 55 25.6 14M26.1 14Q28.8 56 30.0 84Q32.0 52 33.9 14M34.1 13Q36.8 52 38.0 78Q39.9 49 41.9 13M42.9 13Q45.1 44 46.0 65Q47.6 41 49.1 13M50.6 12Q53.0 46 54.0 68Q55.7 43 57.4 12M59.4 12Q61.2 42 62.0 62Q63.3 40 64.6 12M67.2 12Q69.2 36 70.0 52Q71.4 34 72.8 12M74.7 11Q77.0 33 78.0 47Q79.7 31 81.3 11M83.3 11Q85.2 26 86.0 36Q87.4 25 88.7 11M90.1 10Q92.8 24 94.0 33Q95.9 23 97.9 10M99.3 10Q101.2 25 102.0 35Q103.3 24 104.7 10M107.4 10Q109.2 29 110.0 41Q111.3 27 112.6 10M115.4 11Q117.2 31 118.0 45Q119.3 30 120.6 11M122.2 11Q124.9 31 126.0 45Q127.9 30 129.8 11M131.3 12Q133.2 36 134.0 52Q135.4 34 136.7 12M138.2 12Q140.9 44 142.0 66Q143.9 42 145.8 12M146.1 12Q148.8 44 150.0 65Q152.0 41 153.9 12M154.5 13Q157.0 49 158.0 73Q159.7 46 161.5 13M162.1 13Q164.8 51 166.0 75Q168.0 47 169.9 13M170.1 14Q172.8 57 174.0 86Q176.0 53 177.9 14" fill="#cfe3ec" fillOpacity="0.75" strokeWidth="0.9" />
        <path d="M30 100l-6.4 -5.8M30 100l-3.2 -8.4M30 100l0.0 -11.0M30 100l3.2 -8.4M30 100l6.4 -5.8M46 104l-6.4 -5.8M46 104l-3.2 -8.4M46 104l0.0 -11.0M46 104l3.2 -8.4M46 104l6.4 -5.8M62 102l-6.4 -5.8M62 102l-3.2 -8.4M62 102l0.0 -11.0M62 102l3.2 -8.4M62 102l6.4 -5.8M140 103l-6.4 -5.8M140 103l-3.2 -8.4M140 103l0.0 -11.0M140 103l3.2 -8.4M140 103l6.4 -5.8M157 101l-6.4 -5.8M157 101l-3.2 -8.4M157 101l0.0 -11.0M157 101l3.2 -8.4M157 101l6.4 -5.8M172 104l-6.4 -5.8M172 104l-3.2 -8.4M172 104l0.0 -11.0M172 104l3.2 -8.4M172 104l6.4 -5.8" strokeWidth="0.8" />
        <path d="M99 77a3 3.2 0 1 1 0.1 0M95 100Q94 84 99 80Q105 84 104 100ZM103 86l7-1M110 85v4M108 89h4v5h-4Z" fill="#5b4a38" fillOpacity="0.55" />
        <path d="M84 66q-1.8 3 0 3.8q1.8-0.8 0-3.8ZM121 60q-1.8 3 0 3.8q1.8-0.8 0-3.8Z" fill="#5c8f93" fillOpacity="0.7" strokeWidth="0.7" />
        <path d="M8 104Q40 99 78 103T192 102M70 109l24 1M118 108l20-1" strokeWidth="0.8" />
      </>
    ),
  },
  warmhollow: {
    alt: "A sketch of an open chest in a small round cave, ringed by tall leaning mushrooms, with little ones leading out along a low passage",
    lines: (
      <>
        <ellipse cx="82" cy="60" rx="72" ry="46" fill="#e2a044" fillOpacity="0.32" stroke="none" />
        <path d="M8 98Q2 40 44 17T120 15Q152 28 154 58M154 58Q176 62 196 60M150 92Q176 88 196 90" />
        <path d="M60 14l3 14 3-15M84 11l2 17 3-17M108 13l2 11 3-10" fill="#cfe3ec" fillOpacity="0.8" strokeWidth="0.8" />
        <g fill="#e2a044" fillOpacity="0.6">
          <path d="M27 98Q29 72 34 58L39 59Q35 76 34 98ZM16 60Q24 38 40 42Q54 47 54 66Q36 58 16 60Z" />
          <path d="M54 90Q55 62 58 46L62 46Q61 66 61 90ZM40 50Q46 28 62 28Q78 31 80 50Q60 43 40 50Z" />
          <path d="M106 90Q105 66 102 50L106 49Q111 66 112 90ZM84 54Q88 33 104 32Q121 34 126 53Q104 46 84 54Z" />
          <path d="M132 97Q132 82 128 71L132 70Q137 82 138 97ZM114 75Q117 60 129 58Q142 60 146 73Q130 69 114 75Z" />
          <path d="M160 95v-6M155 89q5-7 10 0ZM174 93v-5M170 88q4-6 8 0ZM187 93v-4M184 89q3-5 6 0ZM167 64v-4M164 60q3-5 6 0Z" strokeWidth="0.8" />
        </g>
        <path d="M68 100V86H100V100ZM68 86L72 74H104L100 86M100 100L104 95V74M74 86V100M94 86V100M81 89h6v4h-6Z" fill="#8a6a44" fillOpacity="0.4" />
        <path d="M78 71l-2-7M86 70v-8M94 71l2-7" strokeWidth="0.7" />
        <path d="M20 106Q80 112 140 105M44 110l16 1M104 111l20-1" strokeWidth="0.8" />
      </>
    ),
  },
  stilledfall: {
    alt: "A sketch of a great frozen waterfall broken off above a dark pool, with small frost blooms leading up to it",
    lines: (
      <>
        <ellipse cx="104" cy="56" rx="90" ry="48" fill="#8fb4c8" fillOpacity="0.28" stroke="none" />
        <path d="M5 60Q12 14 50 9T150 9T195 58M8 64Q4 84 10 100M192 62Q197 82 190 98" />
        <path d="M66 9Q69 44 71 82Q74 46 77 9M75 9Q79 40 81 74Q84 42 87 9M85 9Q89 36 91 61Q94 38 97 9M95 9Q99 32 101 53Q104 34 107 9M105 9Q109 33 111 56Q114 34 117 9M115 9Q119 38 121 66Q124 40 127 9M125 9Q129 44 131 78Q134 44 138 9M135 9Q138 46 141 84Q144 48 148 10" fill="#cfe3ec" fillOpacity="0.8" strokeWidth="0.9" />
        <path d="M71 14v30M91 14v20M111 14v18M131 14v28M82 16v22M121 16v24" strokeWidth="0.5" />
        <path d="M70 86l2-15 3 15M79 87l3-11 2 11M130 87l3-12 3 12M140 86l3-15 2 15" fill="#cfe3ec" fillOpacity="0.7" strokeWidth="0.8" />
        <path d="M101 58q-1.8 3 0 3.8q1.8-0.8 0-3.8ZM111 62q-1.8 3 0 3.8q1.8-0.8 0-3.8Z" fill="#5c8f93" fillOpacity="0.7" strokeWidth="0.7" />
        <ellipse cx="108" cy="91" rx="62" ry="9" fill="#5c8f93" fillOpacity="0.4" />
        <path d="M92 90a14 2.6 0 0 0 28 0M84 92a24 4.4 0 0 0 46 1" strokeWidth="0.6" />
        <path d="M22 110l-5-6M22 110l-2-9M22 110l2-9M22 110l5-6M44 104l-4-5M44 104l-1-7M44 104l2-7M44 104l4-4M39 113l-4-5M39 113l0-8M39 113l4-5M60 107l-3-4M60 107l0-6M60 107l3-4" strokeWidth="0.8" />
        <g fill="#e2a044" fillOpacity="0.45" stroke="none"><circle cx="22" cy="106" r="9" /><circle cx="44" cy="101" r="7" /><circle cx="39" cy="111" r="6" /><circle cx="60" cy="104" r="6" /><ellipse cx="106" cy="72" rx="34" ry="18" /></g>
        <path d="M70 110l26 1M126 108l30-1" strokeWidth="0.8" />
      </>
    ),
  },
  farlanding: {
    alt: "A sketch of a lift cage hanging on a cable over a fenced pit, with lanterns along the cable and a tally board in front",
    lines: (
      <>
        <ellipse cx="104" cy="58" rx="88" ry="46" fill="#e2a044" fillOpacity="0.2" stroke="none" />
        <path d="M6 66Q14 16 56 9T150 8T194 60M9 70Q5 90 12 104M191 64Q196 86 189 102" />
        <path d="M10 34Q40 26 66 24T112 17" strokeWidth="1.4" />
        <path d="M26 30v7M60 25v7M90 21v7" strokeWidth="0.8" />
        <path d="M23 37h6v8h-6ZM57 32h6v8h-6ZM87 28h6v8h-6Z" fill="#e2a044" fillOpacity="0.75" strokeWidth="0.9" />
        <path d="M100 12h26M104 17a4 4 0 1 0 8 0a4 4 0 1 0-8 0M113 17h10M113 21v16" />
        <path d="M100 37h27v36h-27ZM100 55h27M106 37v36M113 37v36M120 37v36M98 37h31M98 73h31" fill="#8a6a44" fillOpacity="0.3" strokeWidth="1" />
        <path d="M110 47h6v8h-6Z" fill="#e2a044" fillOpacity="0.8" strokeWidth="0.8" />
        <path d="M92 92L98 82H130L137 92ZM92 92v6h45v-6" fill="#3a2a1c" fillOpacity="0.45" />
        <path d="M92 96V76M98 82V68M130 82V68M137 96V76M98 70h32" strokeWidth="1.2" />
        <ellipse cx="114" cy="93" rx="40" ry="13" stroke="#8c3a22" strokeDasharray="7 3" strokeWidth="1.3" />
        <path d="M52 78h34v24h-34ZM55 102l-3 8M83 102l3 8" fill="#8a6a44" fillOpacity="0.5" />
        <path d="M57 84v7M60 84v7M63 84v7M66 84v7M55.5 90l12-5M71 84v7M74 84v7M77 84v7M80 84v7M69.5 90l12-5" strokeWidth="0.7" />
        <path d="M68 94l1.5 6" stroke="#8c3a22" strokeWidth="1" />
        <path d="M18 108q20 3 32 1M146 106q20 3 34-1" strokeWidth="0.8" />
      </>
    ),
  },
  lastshare: {
    alt: "A sketch of a small lamp burning low beside an open wage box, a lamp-helm propped against it, and daylight in the way out behind",
    lines: (
      <>
        <ellipse cx="60" cy="74" rx="52" ry="38" fill="#e2a044" fillOpacity="0.32" stroke="none" />
        <path d="M8 98Q4 44 36 20T112 10Q170 10 190 48T194 100" />
        <path d="M134 88V40Q136 24 154 23Q172 24 174 40V88Z" fill="#8fb4c8" fillOpacity="0.4" />
        <path d="M130 90V36M178 90V36M126 34h56M126 29h56M126 29v5M182 29v5" strokeWidth="1.3" />
        <path d="M142 82l-10 18M154 82v20M166 82l12 18" strokeWidth="0.5" strokeDasharray="4 3" />
        <path d="M36 98h20M38 98V94H54V98M40 94V76H52V94M38 76H54L50 69H42ZM46 69v-3M41 66a5 5 0 0 1 10 0" fill="#8a6a44" fillOpacity="0.4" />
        <path d="M46 91q-5-6 0-12q5 6 0 12Z" fill="#e2a044" fillOpacity="0.9" strokeWidth="0.8" />
        <path d="M30 78l-9-4M31 70l-7-7M62 70l6-7M46 58v-8M38 60l-3-7M55 60l3-7" strokeWidth="0.7" />
        <path d="M74 104V82H118V104ZM74 82L80 74H124L118 82M118 104L124 96V74" fill="#8a6a44" fillOpacity="0.5" />
        <path d="M80 74Q80 56 88 54H130Q124 58 124 74" fill="#8a6a44" fillOpacity="0.35" />
        <path d="M82 82v22M110 82v22M93 82h7v8h-7Z" strokeWidth="1.3" />
        <path d="M86 70v-10M89 70v-10M92 70v-10M95 70v-10M84.5 68l13-6M101 70v-10M104 70v-10M107 70v-10M110 70v-10M99.5 68l13-6" strokeWidth="0.6" />
        <path d="M117 70v-9" stroke="#8c3a22" strokeWidth="1" />
        <path d="M128 104Q127 86 142 84Q158 85 158 104ZM124 104h38M142 84v7" fill="#5b4a38" fillOpacity="0.7" strokeWidth="1.2" />
        <path d="M137 91h10v9h-10ZM139 91l3-3 3 3" fill="#e2a044" fillOpacity="0.95" />
        <path d="M130 105Q136 112 146 111T157 105M131 95l-6-2M153 95l6-2M142 82v-5" strokeWidth="0.7" />
        <path d="M12 106q30 4 58 1M126 107q30 3 62-2M60 111l20 1" strokeWidth="0.8" />
      </>
    ),
  },
};

/** A page of the cave journal: the delver's own drawing of a sight, and a line under it. */
export function CaveSketch({ sketch }: { sketch: Sketch }) {
  const drawing = DRAWINGS[sketch.id];
  const guide = caveSketchPadGuide(usePlatform(), usePad());
  return (
    <figure className="vm-sketch" data-sketch={sketch.id}>
      <svg viewBox="0 0 200 116" fill="none" stroke="#3a2a1c" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round"
        role="img" aria-label={drawing.alt}>
        {drawing.lines}
      </svg>
      <figcaption>
        <b>{sketch.title}</b>
        <span>{sketch.note}</span>
        {guide && <p className="vm-sketch-pad" style={PAD_GUIDE_STYLE}>{guide}</p>}
      </figcaption>
    </figure>
  );
}
