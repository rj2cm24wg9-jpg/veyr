import { thornMaulIconLabel } from "./thornMaulIconLabel";

/** Bram's Thorn Maul for the bag, the hotbar and the reward card: a root club with moss, thorns and a gold collar (icons.tsx draws it). */
export function ThornMaulArt() {
  const label = thornMaulIconLabel();
  return (
    <g role="img" aria-label={label} focusable="false" fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <title>{label}</title>
      <path d="M6 42 L20 28" strokeWidth={6.5} />
      <path d="M6 42 L20 28" stroke="#6b3d2c" strokeWidth={3.8} />
      <path d="M17 20 L8 17 L20 26 Z M22 13 L16 5 L28 11 Z M33 7 L36 0.5 L39 9 Z M41 13 L46 13.5 L40 20 Z M35 26 L43 32 L30 29 Z M28 31 L31 40.5 L23 32 Z" fill="#ead9b4" strokeWidth={1.4} />
      <path d="M18 27 C16 22 20 15 26 11 C31 7 38 5 41 8 C45 12 42 19 37 24 C32 29 25 33 21 31 C19 30 19 29 18 27 Z" fill="#7a5a3e" />
      <path d="M27 10.5 C32 7 38 5 41 8 C44 11 43 15 40 19 C38 16 36 18 34 15 C32 12 29 14 27 10.5 Z" fill="#66752a" strokeWidth={1.2} />
      <path d="M20 28 C25 25 24 20 28 15 M25 30 C31 27 31 22 37 20" stroke="#3b2618" strokeWidth={2.2} />
      <path d="M15.5 25.5 L22.5 32.5" strokeWidth={6} />
      <path d="M15.5 25.5 L22.5 32.5" stroke="#e0b04e" strokeWidth={3.3} />
      <path d="M5.5 42.5 L7.5 40.5" stroke="#e0b04e" strokeWidth={4.5} />
    </g>
  );
}
