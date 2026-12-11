/**
 * AUDIO-02 Batch 3 — library for fetch-cc0-music.mjs (kept separate so it can be unit-tested).
 * Node 18+, no dependencies.
 */

/** The tracks Batch 3 imports. Pages and file names as listed on OpenGameArt (2026-12). */
export const TRACKS = [
  {
    id: 'cc0_battle_theme_a',
    title: 'Battle Theme A',
    page: 'https://opengameart.org/content/battle-theme-a',
    file: /^battleThemeA\.mp3$/i,
    stem: 'cc0-battle-theme-a',
    role: 'Combat music (rotation with War of the Veyrmarch)',
  },
  {
    id: 'cc0_battle_theme_b',
    title: 'Battle Theme B for RPG',
    page: 'https://opengameart.org/content/battle-theme-b-for-rpg',
    file: /^battleThemeB\.mp3$/i,
    stem: 'cc0-battle-theme-b',
    role: 'Combat music (rotation with War of the Veyrmarch)',
  },
  {
    id: 'cc0_sinister_boss_appears',
    title: 'Sinister Boss Appears!',
    page: 'https://opengameart.org/content/sinister-boss-appears',
    file: /^Sinister Boss Appears\.wav$/i,
    stem: 'cc0-sinister-boss-appears',
    role: 'Boss music for every boss except the Grave King',
  },
];

const LABELS = [
  'Collections:',
  'Favorites:',
  'Preview:',
  'Copyright/Attribution Notice:',
  'Attribution Instructions:',
  'File(s):',
  'Tags:',
  'Art Type:',
];

/** HTML -> plain text, good enough for OpenGameArt node pages. */
export function pageText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text after `label` up to the next known field label. */
export function field(text, label) {
  const i = text.indexOf(label);
  if (i < 0) return null;
  const rest = text.slice(i + label.length);
  let end = rest.length;
  for (const l of LABELS) {
    if (l === label) continue;
    const j = rest.indexOf(l);
    if (j >= 0 && j < end) end = j;
  }
  return rest.slice(0, end).trim();
}

/**
 * The licence gate. Passes only when the page's License(s) field is exactly "CC0":
 * a second licence (dual-licensed), any BY/NC/SA/GPL variant, or a missing field fails.
 */
export function checkLicence(html) {
  const text = pageText(html);
  const licence = field(text, 'License(s):');
  const notice = field(text, 'Copyright/Attribution Notice:') ?? field(text, 'Attribution Instructions:') ?? '';
  const author = (field(text, 'Author:') ?? '').split(/\s(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),/)[0].trim();
  // Warn on words that would change what CC0 means here; a human reads these before import.
  const warn = /\b(permission|non-?commercial|NC\b|not for|personal use|do not|don't|must credit|required)\b/i.test(notice + ' ' + text.slice(0, 4000))
    ? 'The page mentions permission/usage conditions. Read the notice before confirming.'
    : '';
  return { ok: licence === 'CC0', licence, notice, author, warn };
}

/** Absolute URL of the attached file whose name matches `re`, or null. */
export function findFileUrl(html, re, base = 'https://opengameart.org') {
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1].replace(/&amp;/g, '&');
    let name = href.split('/').pop() ?? '';
    try {
      name = decodeURIComponent(name.split('?')[0]);
    } catch {
      /* keep raw */
    }
    if (re.test(name)) return new URL(href, base).href;
  }
  return null;
}

/** Playback gain that brings a track's integrated loudness to the reference track's. */
export function matchGain(refLufs, refGain, newLufs) {
  if (![refLufs, refGain, newLufs].every(Number.isFinite)) return refGain;
  const g = refGain * Math.pow(10, (refLufs - newLufs) / 20);
  return Math.round(Math.max(0.05, Math.min(1, g)) * 100) / 100;
}

/**
 * Write numbers from the lock into placeholders:
 *   `-1 /* FILL:<id>:<key> *\/`  (TypeScript)   and   `{{FILL:<id>:<key>}}`  (Markdown)
 * Throws if a placeholder has no value, so a half-filled manifest can't ship.
 */
export function fillPlaceholders(src, lock) {
  const get = (id, key) => {
    const v = lock[id]?.[key];
    if (v === undefined || v === null || v === '') throw new Error(`no value for ${id}.${key} in the lock file`);
    return v;
  };
  return src
    .replace(/-1 \/\* FILL:(\w+):(\w+) \*\//g, (_, id, key) => String(get(id, key)))
    .replace(/\{\{FILL:(\w+):(\w+)\}\}/g, (_, id, key) => String(get(id, key)));
}

export const hasPlaceholders = (src) => /FILL:\w+:\w+/.test(src);
