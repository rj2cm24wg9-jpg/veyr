import { kingArmsIconLabel } from "./kingArmsIconLabel";

const line = { fill: "none", stroke: "#17110c", strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** The Crownbreaker Axe: grave iron on the king's own bone, his marrow veined through it, his crown split over the eye. */
export function CrownbreakerArt() {
  return (
    <g {...line}>
      <title>{kingArmsIconLabel("crownbreaker")}</title>
      <path d="M32 16 L10 38" strokeWidth={6.6} />
      <path d="M32 16 L10 38" stroke="#e2d4b2" strokeWidth={3.8} />
      <path d="M20.6 27.4 L13.4 34.6" stroke="#5a3a32" strokeWidth={4.4} strokeLinecap="butt" />
      <circle cx={7} cy={38} r={3} fill="#e2d4b2" />
      <circle cx={10} cy={41} r={3} fill="#e2d4b2" />
      <path d="M26.6 14.4 Q19 14.6 14.4 9 Q20.6 9.6 30 11 Z" fill="#5f7468" />
      <path d="M28.6 19.4 L35 13 Q41 16.6 46 14.6 Q46.4 33 27.4 40.4 Q32 30 28.6 19.4 Z" fill="#6d8476" />
      <path d="M46 14.6 Q46.4 33 27.4 40.4 Q29 38 29.6 35.6 Q42 29 42.6 15.4 Z" fill="#d3d6d6" />
      <path d="M32.4 18.6 L35.6 22 L34.6 26.4 L32.6 30.4 M35.6 22 L39.6 23" stroke="#b03036" strokeWidth={1.8} />
      <path d="M28 7.6 L31.6 8.6 L32.6 4 L35.6 7.4 L39.6 5.4 L39.4 9.6 L43 11.6 L38.6 13.4 L39.4 17 Z" fill="#d8a64a" />
    </g>
  );
}
