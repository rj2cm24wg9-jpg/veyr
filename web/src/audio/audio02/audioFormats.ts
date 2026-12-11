/**
 * AUDIO-02 — pick Opus or AAC per browser, and turn asset keys into URLs.
 *
 * AUDIO-01 ships each asset as Opus + m4a. CHECK the real extensions in
 * web/public/audio/ (e.g. `.opus` vs `.webm` vs `.ogg`) and edit
 * DEFAULT_FORMATS to match before wiring this in. UNVERIFIED against the repo.
 */
export interface AudioFormat {
  ext: string;
  mime: string;
}

export const DEFAULT_FORMATS: AudioFormat[] = [
  { ext: 'opus', mime: 'audio/ogg; codecs=opus' },
  { ext: 'm4a', mime: 'audio/mp4; codecs="mp4a.40.2"' },
];

/** `canPlay` is usually `(m) => new Audio().canPlayType(m)`. */
export function pickFormat(
  canPlay: (mime: string) => string,
  formats: AudioFormat[] = DEFAULT_FORMATS,
): AudioFormat {
  for (const f of formats) {
    let r = '';
    try {
      r = canPlay(f.mime);
    } catch {
      r = '';
    }
    if (r === 'probably' || r === 'maybe') return f;
  }
  return formats[formats.length - 1];
}

/** 'music/forest_day' -> '/audio/music/forest_day.opus' */
export function makeUrlResolver(format: AudioFormat, base = '/audio/'): (key: string) => string {
  const b = base.endsWith('/') ? base : `${base}/`;
  return (key) => `${b}${key.replace(/^\/+/, '')}.${format.ext}`;
}
