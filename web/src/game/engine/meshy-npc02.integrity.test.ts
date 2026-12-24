import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MESHY_NPC02,
  MESHY_NPC02_CREDIT_LINE,
  MESHY_NPC02_MODEL_DIR,
  meshyNpc02Url,
  meshyNpc02ByKey,
  meshyNpc02Ktx2Urls,
} from './meshy-npc02.ts';

describe('MESHY_NPC02 registry', () => {
  it('contains exactly 15 assets', () => {
    assert.equal(MESHY_NPC02.length, 15);
  });

  it('every key is a non-empty string', () => {
    for (const a of MESHY_NPC02) {
      assert.equal(typeof a.key, 'string');
      assert.ok(a.key.length > 0, `empty key found`);
    }
  });

  it('all keys are unique', () => {
    const keys = MESHY_NPC02.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('every file is a non-empty string ending with .glb', () => {
    for (const a of MESHY_NPC02) {
      assert.equal(typeof a.file, 'string');
      assert.ok(a.file.endsWith('.glb'), `${a.file} does not end with .glb`);
    }
  });

  it('all files are unique', () => {
    const files = MESHY_NPC02.map((a) => a.file);
    assert.equal(new Set(files).size, files.length);
  });

  it('every sourceFile is a non-empty string ending with .glb', () => {
    for (const a of MESHY_NPC02) {
      assert.equal(typeof a.sourceFile, 'string');
      assert.ok(a.sourceFile.endsWith('.glb'), `${a.sourceFile} does not end with .glb`);
    }
  });

  it('all sourceFiles are unique', () => {
    const sources = MESHY_NPC02.map((a) => a.sourceFile);
    assert.equal(new Set(sources).size, sources.length);
  });

  it('every licence is CC-BY-4.0 with library-plus-terms basis', () => {
    for (const a of MESHY_NPC02) {
      assert.equal(a.licence, 'CC-BY-4.0');
      assert.equal(a.licenceBasis, 'library-plus-terms');
    }
  });

  it('tris are positive integers for every asset', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(Number.isInteger(a.tris), `${a.key} tris not integer`);
      assert.ok(a.tris > 0, `${a.key} tris <= 0`);
    }
  });

  it('skins are non-negative integers', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(Number.isInteger(a.skins), `${a.key} skins not integer`);
      assert.ok(a.skins >= 0, `${a.key} skins < 0`);
    }
  });

  it('animations are non-negative integers', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(Number.isInteger(a.animations), `${a.key} animations not integer`);
      assert.ok(a.animations >= 0, `${a.key} animations < 0`);
    }
  });

  it('clips array length never exceeds animations count', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(a.clips.length <= a.animations, `${a.key}: clips.length ${a.clips.length} > animations ${a.animations}`);
    }
  });

  it('clips are unique within each asset', () => {
    for (const a of MESHY_NPC02) {
      assert.equal(new Set(a.clips).size, a.clips.length, `${a.key} has duplicate clips`);
    }
  });

  it('every role.kind is walking or static', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(
        a.role.kind === 'walking' || a.role.kind === 'static',
        `${a.key} has unexpected role kind ${a.role.kind}`,
      );
    }
  });

  it('has exactly 10 walking NPCs', () => {
    const walking = MESHY_NPC02.filter((a) => a.role.kind === 'walking');
    assert.equal(walking.length, 10);
  });

  it('has exactly 5 static NPCs', () => {
    const statics = MESHY_NPC02.filter((a) => a.role.kind === 'static');
    assert.equal(statics.length, 5);
  });

  it('walking NPCs have skins === 1', () => {
    for (const a of MESHY_NPC02) {
      if (a.role.kind === 'walking') {
        assert.equal(a.skins, 1, `${a.key} walking but skins !== 1`);
      }
    }
  });

  it('static NPCs have skins === 0 and animations === 0', () => {
    for (const a of MESHY_NPC02) {
      if (a.role.kind === 'static') {
        assert.equal(a.skins, 0, `${a.key} static but skins !== 0`);
        assert.equal(a.animations, 0, `${a.key} static but animations !== 0`);
      }
    }
  });

  it('walking defs are unique', () => {
    const defs = MESHY_NPC02
      .filter((a): a is typeof a & { role: { kind: 'walking'; def: string } } => a.role.kind === 'walking')
      .map((a) => a.role.def);
    assert.equal(new Set(defs).size, defs.length);
  });

  it('walking defs match expected set', () => {
    const defs = new Set(
      MESHY_NPC02
        .filter((a): a is typeof a & { role: { kind: 'walking'; def: string } } => a.role.kind === 'walking')
        .map((a) => a.role.def),
    );
    for (const expected of ['brannoc', 'v1', 'v3', 'aldo', 'hob', 'corrin', 'penn', 'miners_wife', 'ivo', 'wenna']) {
      assert.ok(defs.has(expected), `missing walking def ${expected}`);
    }
  });

  it('static areas are only hearthfen or harrenvale', () => {
    for (const a of MESHY_NPC02) {
      if (a.role.kind === 'static') {
        assert.ok(
          a.role.area === 'hearthfen' || a.role.area === 'harrenvale',
          `${a.key} has unexpected area ${a.role.area}`,
        );
      }
    }
  });

  it('has 2 hearthfen statics and 3 harrenvale statics', () => {
    const statics = MESHY_NPC02.filter(
      (a): a is typeof a & { role: { kind: 'static'; area: string } } => a.role.kind === 'static',
    );
    const hearthfen = statics.filter((a) => a.role.area === 'hearthfen');
    const harrenvale = statics.filter((a) => a.role.area === 'harrenvale');
    assert.equal(hearthfen.length, 2);
    assert.equal(harrenvale.length, 3);
  });
});

describe('MESHY_NPC02_CREDIT_LINE', () => {
  it('is the expected attribution string', () => {
    assert.equal(MESHY_NPC02_CREDIT_LINE, 'Model created with Meshy \u2013 CC BY 4.0 License');
  });
});

describe('MESHY_NPC02_MODEL_DIR', () => {
  it('equals /models/', () => {
    assert.equal(MESHY_NPC02_MODEL_DIR, '/models/');
  });
});

describe('meshyNpc02Url', () => {
  it('prepends model dir to filename', () => {
    assert.equal(meshyNpc02Url('shared_npc_forger_a.glb'), '/models/shared_npc_forger_a.glb');
  });

  it('works with arbitrary string', () => {
    assert.equal(meshyNpc02Url('foo.glb'), '/models/foo.glb');
  });
});

describe('meshyNpc02ByKey', () => {
  it('returns the correct asset for a known key', () => {
    const asset = meshyNpc02ByKey('shared_npc_forger_a');
    assert.ok(asset);
    assert.equal(asset.key, 'shared_npc_forger_a');
    assert.equal(asset.file, 'shared_npc_forger_a.glb');
    assert.equal(asset.tris, 10969);
  });

  it('returns undefined for an unknown key', () => {
    assert.equal(meshyNpc02ByKey('nonexistent_key'), undefined);
  });

  it('finds every registered key', () => {
    for (const a of MESHY_NPC02) {
      assert.ok(meshyNpc02ByKey(a.key), `meshyNpc02ByKey failed for ${a.key}`);
    }
  });
});

describe('meshyNpc02Ktx2Urls', () => {
  it('returns an array of length 15', () => {
    const urls = meshyNpc02Ktx2Urls();
    assert.equal(urls.length, 15);
  });

  it('every URL starts with /models/ and ends with .glb', () => {
    for (const url of meshyNpc02Ktx2Urls()) {
      assert.ok(url.startsWith('/models/'), `${url} missing prefix`);
      assert.ok(url.endsWith('.glb'), `${url} missing .glb suffix`);
    }
  });

  it('matches meshyNpc02Url for each asset in order', () => {
    const urls = meshyNpc02Ktx2Urls();
    MESHY_NPC02.forEach((a, i) => {
      assert.equal(urls[i], meshyNpc02Url(a.file));
    });
  });
});
