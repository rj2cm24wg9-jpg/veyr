import { cookieGiftIconLabel } from "./cookieGiftIconLabel";

/** Cookie's Blade and Cookie's Pickaxe for the bag, the hotbar and the reward card: red paint, brass, and a keyhole. */
const Clock = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <>
    <circle cx={x} cy={y} r={r} fill="#8e6826" stroke="#17110c" strokeWidth={1.5} />
    <circle cx={x} cy={y} r={r} fill="none" stroke="#8e6826" strokeWidth={2.4} strokeDasharray="2.2 2.2" />
    <circle cx={x} cy={y} r={r * 0.58} fill="#b8a888" stroke="none" />
    <path d={`M${x} ${y - 0.6} v2.4`} stroke="#17110c" strokeWidth={1.7} />
    <circle cx={x} cy={y - 0.8} r={1.3} fill="#17110c" stroke="none" />
  </>
);

export function CookieBladeArt() {
  const name = cookieGiftIconLabel("blade");
  return (
    <g role="img" aria-label={name} fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <title>{name}</title>
      <path d="M16.5 26 L13.5 23.5 L16 20.8 L18.4 22.8 L20 21 L17.6 18.8 L20.2 16 L22.6 18 L24.4 16 L22 14 L24.6 11.2 L27 13.2 L34.5 7 L44 4 L41.5 13.5 L22 32 Z" fill="#8e6826" />
      <path d="M20.5 26.5 L36 10 L39 9.2 L38.2 12.2 L22.6 28.6 Z" fill="#8e2c22" strokeWidth={1.1} />
      <path d="M11 21 L27.5 37.5" strokeWidth={5.4} />
      <path d="M11 21 L27.5 37.5" stroke="#8e6826" strokeWidth={2.8} />
      <path d="M17 31.5 L10 38.5" strokeWidth={7} />
      <path d="M17 31.5 L10 38.5" stroke="#b8a888" strokeWidth={4.2} />
      <circle cx={5.8} cy={38.6} r={2.7} stroke="#8e6826" strokeWidth={2.2} />
      <circle cx={9.8} cy={42.6} r={2.7} stroke="#8e6826" strokeWidth={2.2} />
      <Clock x={19} y={29.4} r={5.4} />
    </g>
  );
}

export function CookiePickArt() {
  const name = cookieGiftIconLabel("pick");
  return (
    <g role="img" aria-label={name} fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <title>{name}</title>
      <path d="M9 43 L33 12" strokeWidth={7} />
      <path d="M9 43 L33 12" stroke="#8e2c22" strokeWidth={4.2} />
      <path d="M10 41.7 L15.5 34.6" stroke="#b8a888" strokeWidth={4.8} />
      <path d="M20 28.8 L21 27.5 M23 24.9 L24 23.6" stroke="#b8a888" strokeWidth={4.2} strokeLinecap="butt" />
      <path d="M10 9.5 C19 4 31 6 38 12.5 C44 19 46 28 42.5 38 C40.5 29 37 22.5 32 18 C26.5 13.5 19 10.5 10 9.5 Z" fill="#8e6826" />
      <Clock x={32.6} y={14} r={5.4} />
    </g>
  );
}
