import { useEffect, useState } from "react";
import { useMedia } from "./useMedia";

/** Touch phones, either way up: the same screens phoneHud.css arranges. */
export const PHONE = "(orientation: landscape) and (max-height: 460px) and (pointer: coarse), (orientation: portrait) and (max-width: 600px) and (pointer: coarse)";
/** Long enough to read a card's two lines before it folds. */
export const NEWS_MS = 6_000;

/**
 * Quest cards on a phone: `news` (the step in hand) opens the card for a few seconds, then it folds to
 * its title so the world has the screen. A tap opens or folds it. `phone` is false on larger screens,
 * where a card stays as it was.
 */
export function useFold(news: string | null, query = PHONE) {
  const phone = useMedia(query);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    if (!phone || news === null) return;
    setOpen(true);
    const t = setTimeout(() => setOpen(false), NEWS_MS);
    return () => clearTimeout(t);
  }, [phone, news]);
  return { phone, open: !phone || open, toggle: () => setOpen((was) => !was) };
}
