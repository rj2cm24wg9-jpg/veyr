import { heartwoodHatchetIconLabel } from "./heartwoodHatchetIconLabel";

/** The Heartwood Hatchet for the bag, the hotbar and the smith's list: red heartwood, moss wraps, hooked iron, a warm coal in the eye. */
export function HeartwoodHatchetArt() {
  return (
    <g fill="none" stroke="#17110c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <title>{heartwoodHatchetIconLabel("hatchet")}</title>
      <path d="M8 42 L30 15" strokeWidth={6.8} />
      <path d="M8 42 L30 15" stroke="#9c452e" strokeWidth={4} />
      <path d="M12.5 33.5 L17.5 34 M17 28 L22 28.5 M21.5 22.5 L26.5 23" stroke="#4c5a1e" strokeWidth={2.6} />
      <path d="M8 42 L10 39.5" stroke="#7a7874" strokeWidth={4.6} />
      <path d="M28 10 L19 7 L26 16 Z" fill="#6a6864" strokeWidth={1.4} />
      <path d="M27 9 L34 14.5 C38 14 41 11 43 5.5 C47 15 45 27 36 34 C37 28 35 23 30 20.5 L25 16 Z" fill="#6a6864" />
      <path d="M43 5.5 C47 15 45 27 36 34 C41 26 42.5 15 43 5.5 Z" fill="#aaa69e" strokeWidth={1.2} />
      <circle cx={30.5} cy={14.5} r={2.7} fill="#ffa446" strokeWidth={1.3} />
    </g>
  );
}
