import { smackoIconDecor } from "./smackoIconLabel";

/** Smacko for the bag, the hotbar and the reward card: a chewed blade, Boe's red collar and its bell.
 *  Those slots already name the weapon, so this drawing stays decorative. */
export function SmackoArt() {
  const decor = smackoIconDecor();
  return (
    <g aria-hidden={decor.ariaHidden} focusable={decor.focusable} fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <path d="M15.5 26 L20.5 21 L22.8 22 L23 18.6 L27 14.6 L29.4 15.6 L29.4 12.2 L36 6.4 L44 4 L42.6 12.6 L22 33 Z" fill="#8d949c" />
      <path d="M43 5 L41.4 12 L22 31.4 L20.4 29.8 Z" fill="#c9ced3" stroke="none" />
      <path d="M17.5 30.5 L9 39" strokeWidth={7} />
      <path d="M17.5 30.5 L9 39" stroke="#5a3c28" strokeWidth={4.2} />
      <circle cx={6} cy={39.6} r={2.6} fill="#cdbb98" />
      <circle cx={8.6} cy={42.2} r={2.6} fill="#cdbb98" />
      <path d="M10.6 21.6 L26.6 37.6" strokeWidth={8.4} strokeLinecap="butt" />
      <path d="M11.4 22.4 L25.8 36.8" stroke="#9a2a22" strokeWidth={5.6} strokeLinecap="butt" />
      <path d="M14.6 25.6 h.1 M18.6 29.6 h.1 M22.6 33.6 h.1" stroke="#d8a64a" strokeWidth={2.4} />
      <circle cx={29.6} cy={39.6} r={5} fill="#b5893a" />
      <path d="M24.8 38.8 L34.4 40.4" strokeWidth={1.3} />
      <path d="M29 42 L28.4 44.4" strokeWidth={2} />
    </g>
  );
}
