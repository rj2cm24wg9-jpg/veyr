import { homeArmsIconLabel } from "./homeArmsIconLabel";

const line = { fill: "none", stroke: "#17110c", strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** The Hearthforged Blade for the bag, the hotbar and the craft list: hammered copper over a coal-black heart. */
export function HearthforgedArt() {
  return (
    <g {...line}>
      <title>{homeArmsIconLabel("hearthforged")}</title>
      <path d="M15 33 L8 40" strokeWidth={7} />
      <path d="M15 33 L8 40" stroke="#8a5f3c" strokeWidth={4} />
      <circle cx={7} cy={41} r={3.2} fill="#c0714a" />
      <path d="M43 5 Q42 15 35 21 L19 35 L13 29 L27 13 Q33 6 43 5 Z" fill="#c67a50" />
      <path d="M43 5 Q42 15 35 21 L19 35 L16 32 Z" fill="#e9ac7c" stroke="none" />
      <path d="M34 14 L18.6 29.4" stroke="#3a2f2e" strokeWidth={3} />
      <path d="M21.8 26.2 L17.4 30.6" stroke="#ff9a3c" strokeWidth={2.2} />
      <path d="M8 26 Q13 25 16.4 31.6 Q23 35 22 40 Q17 37 13.4 34.6 Q11 31 8 26 Z" fill="#83868c" />
      <circle cx={14.9} cy={33.1} r={1.8} fill="#e0a070" />
    </g>
  );
}

/** The Riveted War Axe: a bright plate let over a black one, every rivet showing. */
export function RivetedAxeArt() {
  return (
    <g {...line}>
      <title>{homeArmsIconLabel("riveted")}</title>
      <path d="M32 16 L8 40" strokeWidth={7} />
      <path d="M32 16 L8 40" stroke="#94693f" strokeWidth={4.2} />
      <path d="M20 28 L12.6 35.4" stroke="#65402f" strokeWidth={4.6} strokeLinecap="butt" />
      <path d="M17.6 9.6 L22.4 4.8 L28.4 10.8 L23.6 15.6 Z" fill="#6c6f76" />
      <path d="M28.4 20.4 L36.4 12.4 L41 14 L31.6 26 Z" fill="#54565d" />
      <path d="M36.4 11 Q43 12 46 8.6 Q47.4 28 26.6 39 Q30.6 32 29 26.6 Q36 21 36.4 11 Z" fill="#9a9da2" />
      <path d="M46 8.6 Q47.4 28 26.6 39 Q28 36.6 28.6 34.6 Q42.6 26 42.8 11 Z" fill="#dcdedd" />
      <path d="M24 13.4 L34.6 24" stroke="#17110c" strokeWidth={8} strokeLinecap="butt" />
      <path d="M25 14.4 L33.6 23" stroke="#8a8d94" strokeWidth={5.6} strokeLinecap="butt" />
      <g fill="#dca24e" strokeWidth={1.1}>
        <circle cx={39.6} cy={16} r={1.8} /><circle cx={37.6} cy={22} r={1.8} /><circle cx={33} cy={27.6} r={1.8} /><circle cx={24} cy={24} r={1.6} /><circle cx={19.6} cy={28.4} r={1.6} />
      </g>
    </g>
  );
}

/** The Ember-Tip Spear: a smith's tongs shut for good on a point that never cooled. */
export function EmberTipArt() {
  return (
    <g {...line}>
      <title>{homeArmsIconLabel("ember")}</title>
      <path d="M27 21 L5 43" strokeWidth={5.6} />
      <path d="M27 21 L5 43" stroke="#94693f" strokeWidth={3} />
      <path d="M27 21 L18 30" stroke="#443a36" strokeWidth={3.2} strokeLinecap="butt" />
      <path d="M44 4 L38.6 17 Q34 22 26 22 Q26 14 31 9.4 Z" fill="#d4581c" />
      <path d="M44 4 L38.6 17 L33.6 14.4 L31 9.4 Z" fill="#ff9a3c" stroke="none" />
      <path d="M44 4 L40 12.6 L37.4 10.6 L35.4 8 Z" fill="#ffe0a0" stroke="none" />
      <path d="M44 4 L38.6 17 Q34 22 26 22 Q26 14 31 9.4 Z" />
      <path d="M24.4 23.6 Q20.6 15 27.6 8.6 L30.4 11 Q26 15.6 27.4 20.6 Q32.4 22 37 17.6 L39.4 20.4 Q33 27.4 24.4 23.6 Z" fill="#8a8d94" />
      <circle cx={25.6} cy={22.4} r={2} fill="#dca24e" />
    </g>
  );
}
