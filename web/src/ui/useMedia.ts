import { useEffect, useState } from "react";

/** The reference HUD arrangement (Docs/HUD_OVERHAUL_BRIEF.md): quest tracker under the vitals, compass top centre, hotbar bottom centre. Smaller screens keep the phone lanes checked by scripts/ui-layout.mjs. Keep in step with the same query in styles.css. */
export const REF_LAYOUT = "(orientation: landscape) and (min-width: 1000px) and (min-height: 560px)";

/** Whether a CSS media query matches, kept current as the window changes. */
export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
