/**
 * VOICE-01: the name a spoken line goes by. A line is its speaker and its words, so the game, the generator and the
 * checks all reach the same name from the text alone: nobody writes an id, and a line whose words change is a new
 * line that shows up as not voiced yet (tools/voice/README.md).
 */

/** The words as the name sees them: one form of quote, dash and space, so retyping punctuation does not lose a recording. */
export function plain(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ")
    .trim();
}

/** FNV-1a, 32 bits, over UTF-16 units: small, and the same in the browser and in Node. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/** Seven base-36 digits always, so a pack can be cut into records by length alone. */
export const KEY_LENGTH = 7;
export function lineKey(who: string, text: string): string {
  return fnv1a(`${who}|${plain(text)}`).toString(36).padStart(KEY_LENGTH, "0");
}
