/**
 * VOICE-01: checks the directions in delivery/. A direction changes how a line is said and never what is said: what is
 * heard has to be what is read. So, with everything taken out that is not a word, both must be the same.
 *
 *   node --experimental-strip-types tools/voice/delivery.mjs
 */
import { lineKey, plain } from "../../web/src/voice/key.ts";
import { allLines } from "./lines.mjs";
import { CAST, count, isMain, readDelivery } from "./shared.mjs";

/** plain words in square brackets: [short pause], [to herself] */
const TAG = /\[[a-z][a-z ,'-]*\]/gi;
/** a word, or a sound between slashes in place of one */
const WORD = /\/[^/\s]+\/|[\p{L}\p{N}']+/gu;
const words = (text) => (plain(text).match(WORD) ?? []).map((w) => (w[0] === "/" ? w : w.toLowerCase().replace(/^'+|'+$/g, ""))).filter(Boolean);

/** What is wrong with these directions, in words. `lines` is every line of the game. */
export function check(delivery, lines) {
  const said = new Set(lines.map((l) => `${l.who}/${l.key}`)), wrong = [];
  for (const l of lines) if (/[[\]]/.test(l.text)) wrong.push(`${l.who}: the player would read the direction: it belongs in delivery/\n    shown     ${l.text}`);
  for (const [who, set] of Object.entries(delivery)) {
    const sounds = Object.entries(CAST[who]?.pronunciation ?? {});
    for (const [text, how] of Object.entries(set)) {
      const say = (what) => wrong.push(`${who}: ${what}\n    shown     ${text}\n    directed  ${how}`);
      if (!said.has(`${who}/${lineKey(who, text)}`)) { say("the game no longer has this line"); continue; }
      const bare = how.replace(TAG, " ");
      if (/[[\]]/.test(bare)) { say("a direction is plain words in square brackets"); continue; }
      const a = words(text), b = words(bare), i = a.findIndex((w, n) => w !== b[n] && !sounds.some(([word, ipa]) => word.toLowerCase() === w && b[n] === `/${ipa}/`));
      if (i >= 0) say(`not the same words: "${a[i]}" is read, "${b[i] ?? "nothing"}" is said${b[i]?.[0] === "/" ? " (how a word sounds goes under pronunciation in cast.json first)" : ""}`);
      else if (b.length > a.length) say(`not the same words: "${b[a.length]}" is said and not read`);
    }
  }
  return wrong;
}

if (isMain(import.meta.url)) {
  const delivery = readDelivery(), wrong = check(delivery, allLines());
  for (const w of wrong) console.error(w);
  const n = Object.values(delivery).reduce((sum, set) => sum + Object.keys(set).length, 0);
  console.log(`${count(n)} directed lines of ${Object.keys(delivery).length} people, ${wrong.length} wrong`);
  process.exitCode = wrong.length ? 1 : 0;
}
