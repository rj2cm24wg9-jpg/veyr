import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { captions } from "../voice/captions";
import { useMedia } from "./useMedia";

/** Touch phones, either way up: the same screens phoneHud.css arranges. */
export const PHONE = "(orientation: landscape) and (max-height: 460px) and (pointer: coarse), (orientation: portrait) and (max-width: 600px) and (pointer: coarse)";
/** All but the tall ones, upright: no room for an open card and the subtitles, which captions.css holds to the same screens. */
const TIGHT = "(orientation: landscape) and (max-height: 460px) and (pointer: coarse), (orientation: portrait) and (max-width: 600px) and (max-height: 779px) and (pointer: coarse)";
/** Long enough to read a card's two lines before it folds. */
export const NEWS_MS = 6_000;

/**
 * Quest cards on a phone: `news` (the step in hand) opens the card for a few seconds, then it folds to
 * its title so the world has the screen. A tap opens or folds it. `phone` is false on larger screens,
 * where a card stays as it was. A card that `yields` lies where the subtitles do on all but tall phones:
 * there it is folded while people talk, with nothing to tap (`phone` is false for as long), and its few
 * seconds begin when they are done.
 */
export function useFold(news: string | null, query = PHONE, yields = true) {
  const phone = useMedia(query), tight = useMedia(TIGHT) && yields;
  const talking = useSyncExternalStore(captions.subscribe, captions.talking) && tight;
  const [kept, setOpen] = useState(true);
  const open = kept && !talking;
  const unread = useRef(false);
  useEffect(() => {
    unread.current = phone && news !== null;
    if (unread.current) setOpen(true);
  }, [phone, news]);
  useEffect(() => {
    if (!unread.current || talking) return;
    const t = setTimeout(() => setOpen(false), NEWS_MS);
    return () => clearTimeout(t);
  }, [phone, news, talking]);
  // folded, by the clock or by a tap: from here on it stays as the player leaves it
  useEffect(() => {
    if (!kept) unread.current = false;
  }, [kept]);
  return { phone: phone && !talking, open: !phone || open, toggle: () => setOpen(!open) };
}
