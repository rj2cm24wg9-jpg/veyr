import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { missingKeys } from '../musicDirector.ts';
import { veyrmarchMusicConfig } from '../veyrmarchMusic.config.ts';

// web/src/audio/audio02/__tests__ -> web/public/audio
// node:test has no __dirname (ESM): derive it from import.meta.url.
const __dirname = dirname(fileURLToPath(import.meta.url));
const AUDIO_DIR = resolve(__dirname, '../../../../public/audio');

function stemsOnDisk(): string[] {
  const out = new Set<string>();
  for (const dir of ['music', 'amb']) {
    const p = join(AUDIO_DIR, dir);
    if (!existsSync(p)) continue;
    for (const f of readdirSync(p)) out.add(`${dir}/${f.replace(/\.[^.]+$/, '')}`);
  }
  return [...out];
}

// Placeholders in veyrmarchMusic.config.ts are wired to the real on-disk
// stems (4 music tracks + 6 ambience loops). Combat/boss stay undefined on
// purpose: their tracks are the not-yet-downloaded CC0 shortlist (Battle
// Theme A / Sinister Boss Appears — see AUDIO-02_CREDITS_PENDING.md), and
// missingKeys() skips undefined tracks, so this passes without them.
// If a wired key ever goes missing from disk, this test fails and names it.
describe('veyrmarchMusic.config vs web/public/audio', { skip: !existsSync(AUDIO_DIR) }, () => {
  it('every music/ambience key exists on disk', () => {
    assert.deepEqual(missingKeys(veyrmarchMusicConfig(() => 'probably'), stemsOnDisk()), []);
  });
});
