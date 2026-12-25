import { bossArmsIconLabel } from "./bossArmsIconLabel";

const line = { fill: "none", stroke: "#17110c", strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** Stevie's Flipper for the bag, the hotbar and the reward card: a slotted plate, still hot at the edge, an apron tied to the neck. */
export function FlipperArt() {
  return (
    <g {...line}>
      <title>{bossArmsIconLabel("flipper")}</title>
      <path d="M24 24 L16.5 31.5" strokeWidth={5.4} />
      <path d="M24 24 L16.5 31.5" stroke="#7d8086" strokeWidth={2.6} />
      <path d="M22 18.6 L29.4 26 L37.6 24.4 L45 17 L31 3 L23.6 10.4 Z" fill="#4a4240" />
      <path d="M28.6 5.4 L31 3 L45 17 L42.6 19.4 Z" fill="#e2762c" />
      <path d="M26 17 L31 12 M29 20 L34 15 M32 23 L37 18" stroke="#cfc7b8" strokeWidth={1.9} />
      <path d="M15.6 32.4 L6 42" strokeWidth={7.4} />
      <path d="M15.6 32.4 L6 42" stroke="#8a5f3c" strokeWidth={4.6} />
      <path d="M13 35 h.1 M8.8 39.2 h.1" stroke="#d8a64a" strokeWidth={2.2} />
      <path d="M17 30.4 L27.4 33.4 L25 36 L28 39.4 L22.4 40.6 L17.4 33.6 Z" fill="#a33026" />
      <path d="M21 32.6 L23.4 36.6" stroke="#e0d3b8" strokeWidth={2} />
      <circle cx={17} cy={31.4} r={2.8} fill="#a33026" />
    </g>
  );
}

/** Finlay's Longsword: a black blade with a bright edge and gold letters, winged guard, wheel pommel. */
export function LongswordArt() {
  return (
    <g {...line}>
      <title>{bossArmsIconLabel("longsword")}</title>
      <path d="M13.6 31 L38 6.6 L45 3 L41.4 10 L17 34.4 Z" fill="#2f3138" />
      <path d="M44 4 L40.4 9.4 L17 32.8 L16.2 32 Z" fill="#b9bec6" stroke="none" />
      <path d="M21.4 26 L24 23.4 M26 21.4 L28.6 18.8 M30.6 16.8 L32.6 14.8" stroke="#d8a64a" strokeWidth={1.7} />
      <path d="M16.6 24.4 L19.6 27.4 M20.6 28.4 L23.6 31.4" stroke="#17110c" strokeWidth={2.6} />
      <path d="M14 34 L8 40" strokeWidth={6} />
      <path d="M14 34 L8 40" stroke="#5a3a42" strokeWidth={3.4} />
      <path d="M11 22 Q9.4 28.6 14.4 33.6 Q19.4 38.6 26 37 Q20.6 34.6 17 31 Q13.4 27.4 11 22 Z" fill="#3a3c44" />
      <path d="M15.7 29.3 L18.7 32.3 L15.7 35.3 L12.7 32.3 Z" fill="#c99a48" />
      <circle cx={6.8} cy={41.2} r={3.8} fill="#c99a48" />
      <circle cx={6.8} cy={41.2} r={1.3} fill="#2f3138" />
    </g>
  );
}
