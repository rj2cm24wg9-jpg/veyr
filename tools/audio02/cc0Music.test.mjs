import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { TRACKS, checkLicence, fillPlaceholders, findFileUrl, hasPlaceholders, matchGain } from './cc0Music.mjs';

/** Shaped like an OpenGameArt node page (field labels and markup). */
const page = ({ licence = '<a href="http://creativecommons.org/publicdomain/zero/1.0/">CC0</a>', notice = '', file = 'battleThemeA.mp3' } = {}) => `
<html><head><script>var x = "License(s): GPL";</script></head><body>
<div class="field-label">Author:&nbsp;</div><div><a href="/users/cynicmusic">cynicmusic</a> Sunday, March 2, 2014 - 10:00</div>
<div class="field-label">Art Type:&nbsp;</div><div>Music</div>
<div class="field-label">Tags:&nbsp;</div><div>RPG Battle epic</div>
<div class="field-label">License(s):&nbsp;</div><div class="field-items"><div class="field-item even">${licence}</div></div>
<div class="field-label">Collections:&nbsp;</div><div>CC0 Music</div>
<div class="field-label">Favorites:&nbsp;</div><div>260</div>
${notice ? `<div class="field-label">Copyright/Attribution Notice:&nbsp;</div><div>${notice}</div>` : ''}
<div class="field-label">File(s):&nbsp;</div>
<span class="file"><a href="https://opengameart.org/sites/default/files/${encodeURIComponent(file)}">${file}</a> 3.3 Mb</span>
</body></html>`;

describe('checkLicence', () => {
  it('passes exactly CC0 and reads the author', () => {
    const c = checkLicence(page());
    assert.equal(c.ok, true);
    assert.equal(c.licence, 'CC0');
    assert.equal(c.author, 'cynicmusic');
  });
  it('rejects dual licences, BY, NC, SA, GPL and a missing field', () => {
    for (const l of ['CC0 CC-BY 3.0', 'CC-BY 4.0', 'CC-BY-NC 3.0', 'CC-BY-SA 3.0', 'GPL 3.0', 'OGA-BY 3.0', '']) {
      assert.equal(checkLicence(page({ licence: l })).ok, false, l);
    }
    assert.equal(checkLicence('<html><body>no fields</body></html>').ok, false);
  });
  it('ignores script text that mentions a licence', () => {
    assert.equal(checkLicence(page()).licence, 'CC0');
  });
  it('surfaces permission notices for a human to read', () => {
    const c = checkLicence(page({ notice: 'You may use it if you contact me for permission' }));
    assert.equal(c.ok, true);
    assert.match(c.notice, /permission/);
    assert.match(c.warn, /Read the notice/);
  });
});

describe('findFileUrl', () => {
  it('finds attachments by name, including spaces', () => {
    assert.equal(findFileUrl(page(), TRACKS[0].file), 'https://opengameart.org/sites/default/files/battleThemeA.mp3');
    const boss = page({ file: 'Sinister Boss Appears.wav' });
    assert.equal(findFileUrl(boss, TRACKS[2].file), 'https://opengameart.org/sites/default/files/Sinister%20Boss%20Appears.wav');
    assert.equal(findFileUrl(page(), /^nope\.mp3$/), null);
  });
});

describe('matchGain', () => {
  it('matches loudness to the reference track, within (0.05, 1]', () => {
    assert.equal(matchGain(-16, 0.5, -16), 0.5);
    assert.equal(matchGain(-16, 0.5, -10), 0.25); // 6 dB louder -> half the gain
    assert.equal(matchGain(-16, 0.5, -30), 1); // capped
    assert.equal(matchGain(-16, 0.5, Number.NaN), 0.5); // unmeasured -> reference gain
  });
});

describe('fillPlaceholders', () => {
  const lock = { cc0_battle_theme_a: { durationSec: 123.45, gain: 0.42, sha256: 'abc' } };
  it('fills TypeScript and Markdown placeholders', () => {
    const ts = 'durationSec: -1 /* FILL:cc0_battle_theme_a:durationSec */, gain: -1 /* FILL:cc0_battle_theme_a:gain */';
    assert.equal(fillPlaceholders(ts, lock), 'durationSec: 123.45, gain: 0.42');
    assert.equal(fillPlaceholders('| {{FILL:cc0_battle_theme_a:sha256}} |', lock), '| abc |');
    assert.equal(hasPlaceholders(fillPlaceholders(ts, lock)), false);
  });
  it('refuses to half-fill', () => {
    assert.throws(() => fillPlaceholders('-1 /* FILL:cc0_battle_theme_b:gain */', lock), /cc0_battle_theme_b\.gain/);
  });
});

describe('TRACKS', () => {
  it('ids and stems are unique and stems are safe filenames', () => {
    assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
    for (const t of TRACKS) assert.match(t.stem, /^[a-z0-9-]+$/);
  });
});
