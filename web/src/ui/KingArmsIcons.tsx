const line = { fill: "none", stroke: "#17110c", strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** The Soulbreaker Pickaxe for the bag, the hotbar and the reward card: a steel beak in a gold eye, a blessing tied to the haft. */
export function SoulbreakerArt() {
  return (
    <g {...line}>
      <path d="M33 15 L7 41" strokeWidth={7} />
      <path d="M33 15 L7 41" stroke="#8a5f3c" strokeWidth={4.2} />
      <path d="M26.6 21.4 L19.6 28.4" strokeWidth={8.4} />
      <path d="M26.6 21.4 L19.6 28.4" stroke="#e0d3b8" strokeWidth={5.6} strokeLinecap="butt" />
      <path d="M22 27 L27 38 L22.6 36.8 L19 30 Z" fill="#e0d3b8" />
      <path d="M24.6 20.6 L27.6 23.6 M21.6 23.6 L24.6 26.6" stroke="#5a4436" strokeWidth={1.3} />
      <path d="M27.6 11.6 Q20 5.6 8.6 8.4 L5 6 L4.4 13.6 L8.8 13.4 Q18 12 24.4 17.4 Z" fill="#a4a9b0" />
      <path d="M36.4 20.4 Q42.6 28.6 41.4 43.6 Q36.6 31.6 30.6 23.6 Z" fill="#c9cdd1" />
      <path d="M27 9.6 L38.4 21 L33.4 26 L22 14.6 Z" fill="#5f7468" />
      <circle cx={30.2} cy={17.8} r={4} fill="#c99a48" />
      <circle cx={30.2} cy={17.8} r={1.7} fill="#ffb04c" stroke="none" />
      <circle cx={21.6} cy={26.6} r={2.4} fill="#a33026" />
    </g>
  );
}

/** The Crownbreaker Axe: grave iron on the king's own bone, his marrow veined through it, his crown split over the eye. */
export function CrownbreakerArt() {
  return (
    <g {...line}>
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
