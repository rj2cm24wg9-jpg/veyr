import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { imageSize, readGlb } from './glbInfo.ts';
import type { GlbInfo, GlbImage } from './glbInfo.ts';

// ---------------------------------------------------------------------------
// Helper: build a minimal valid GLB buffer from a glTF JSON object
// ---------------------------------------------------------------------------
function buildGlb(json: object, bin?: Buffer): Buffer {
  const jsonStr = JSON.stringify(json);
  // JSON chunk must be padded to 4-byte alignment with spaces (0x20)
  const jsonPad = (4 - (jsonStr.length % 4)) % 4;
  const jsonChunkLen = jsonStr.length + jsonPad;

  let totalLen = 12 + 8 + jsonChunkLen; // header + JSON chunk header + JSON data
  let binChunkLen = 0;
  if (bin) {
    const binPad = (4 - (bin.length % 4)) % 4;
    binChunkLen = bin.length + binPad;
    totalLen += 8 + binChunkLen;
  }

  const buf = Buffer.alloc(totalLen);
  // GLB header
  buf.writeUInt32LE(0x46546c67, 0); // magic
  buf.writeUInt32LE(2, 4);          // version
  buf.writeUInt32LE(totalLen, 8);   // total length

  // JSON chunk
  let off = 12;
  buf.writeUInt32LE(jsonChunkLen, off);
  buf.writeUInt32LE(0x4e4f534a, off + 4);
  buf.write(jsonStr, off + 8, 'utf8');
  // pad with spaces
  for (let i = 0; i < jsonPad; i++) buf[off + 8 + jsonStr.length + i] = 0x20;
  off += 8 + jsonChunkLen;

  // BIN chunk
  if (bin) {
    buf.writeUInt32LE(binChunkLen, off);
    buf.writeUInt32LE(0x004e4942, off + 4);
    bin.copy(buf, off + 8);
    // pad with zeros (already zero from alloc)
  }

  return buf;
}

// Helper: write a GLB buffer to a tmp file, call readGlb, clean up
import { writeFileSync, unlinkSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

function readGlbFromJson(json: object, bin?: Buffer): GlbInfo {
  const dir = mkdtempSync(join(tmpdir(), 'glbtest-'));
  const p = join(dir, 'test.glb');
  writeFileSync(p, buildGlb(json, bin));
  try {
    return readGlb(p);
  } finally {
    unlinkSync(p);
  }
}

// ---------------------------------------------------------------------------
// imageSize — pure function tests (no filesystem)
// ---------------------------------------------------------------------------
describe('imageSize', () => {
  it('returns missing for null input', () => {
    const r = imageSize(null);
    assert.equal(r.w, null);
    assert.equal(r.h, null);
    assert.equal(r.fmt, 'missing');
  });

  it('returns unknown for empty buffer', () => {
    const r = imageSize(Buffer.alloc(0));
    assert.equal(r.fmt, 'unknown');
    assert.equal(r.w, null);
    assert.equal(r.h, null);
  });

  it('returns unknown for short random buffer', () => {
    const r = imageSize(Buffer.from([0x00, 0x01, 0x02]));
    assert.equal(r.fmt, 'unknown');
  });

  // --- PNG ---
  it('detects PNG and reads dimensions', () => {
    // Minimal PNG-like header: 89 50 4E 47 ... then IHDR at offset 16
    const buf = Buffer.alloc(25);
    buf.writeUInt32BE(0x89504e47, 0); // PNG magic
    buf.writeUInt32BE(0x0d0a1a0a, 4);
    // IHDR length at 8, type at 12
    buf.writeUInt32BE(13, 8);
    buf.write('IHDR', 12, 'ascii');
    buf.writeUInt32BE(320, 16); // width
    buf.writeUInt32BE(240, 20); // height
    buf[24] = 8; // bit depth
    const r = imageSize(buf);
    assert.equal(r.fmt, 'png');
    assert.equal(r.w, 320);
    assert.equal(r.h, 240);
  });

  it('PNG dimensions are finite positive numbers', () => {
    const buf = Buffer.alloc(25);
    buf.writeUInt32BE(0x89504e47, 0);
    buf.writeUInt32BE(0x0d0a1a0a, 4);
    buf.writeUInt32BE(13, 8);
    buf.write('IHDR', 12, 'ascii');
    buf.writeUInt32BE(1, 16);
    buf.writeUInt32BE(1, 20);
    const r = imageSize(buf);
    assert.equal(r.fmt, 'png');
    assert.ok(Number.isFinite(r.w) && (r.w as number) > 0);
    assert.ok(Number.isFinite(r.h) && (r.h as number) > 0);
  });

  // --- JPEG ---
  it('detects JPEG from SOI marker', () => {
    // SOI + a SOF0 frame
    const buf = Buffer.alloc(20);
    buf[0] = 0xff; buf[1] = 0xd8; // SOI
    buf[2] = 0xff; buf[3] = 0xc0; // SOF0
    buf.writeUInt16BE(17, 4);      // segment length
    buf[6] = 8;                    // precision
    buf.writeUInt16BE(480, 7);     // height
    buf.writeUInt16BE(640, 9);     // width
    const r = imageSize(buf);
    assert.equal(r.fmt, 'jpeg');
    assert.equal(r.w, 640);
    assert.equal(r.h, 480);
  });

  it('JPEG with no SOF returns null dimensions', () => {
    // Just SOI + some non-SOF markers
    const buf = Buffer.alloc(6);
    buf[0] = 0xff; buf[1] = 0xd8;
    buf[2] = 0xff; buf[3] = 0xd9; // EOI
    const r = imageSize(buf);
    assert.equal(r.fmt, 'jpeg');
    assert.equal(r.w, null);
    assert.equal(r.h, null);
  });

  // --- WebP VP8X ---
  it('detects WebP VP8X and reads dimensions', () => {
    const buf = Buffer.alloc(31);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(buf.length - 8, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8X', 12, 'ascii');
    buf.writeUInt32LE(10, 16); // chunk size
    // flags at 20
    buf.writeUIntLE(127, 24, 3); // width - 1
    buf.writeUIntLE(63, 27, 3);  // height - 1
    const r = imageSize(buf);
    assert.equal(r.fmt, 'webp');
    assert.equal(r.w, 128);
    assert.equal(r.h, 64);
  });

  // --- WebP VP8L ---
  it('detects WebP VP8L and reads dimensions', () => {
    const buf = Buffer.alloc(31);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(buf.length - 8, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8L', 12, 'ascii');
    buf.writeUInt32LE(10, 16);
    buf[20] = 0x2f; // signature byte
    // pack width-1 in bits 0..13, height-1 in bits 14..27
    const w = 256, h = 128;
    const v = ((w - 1) & 0x3fff) | (((h - 1) & 0x3fff) << 14);
    buf.writeUInt32LE(v, 21);
    const r = imageSize(buf);
    assert.equal(r.fmt, 'webp');
    assert.equal(r.w, w);
    assert.equal(r.h, h);
  });

  // --- WebP VP8 (lossy) ---
  it('detects WebP VP8 lossy and reads dimensions', () => {
    const buf = Buffer.alloc(31);
    buf.write('RIFF', 0, 'ascii');
    buf.writeUInt32LE(buf.length - 8, 4);
    buf.write('WEBP', 8, 'ascii');
    buf.write('VP8 ', 12, 'ascii');
    buf.writeUInt32LE(14, 16);
    // VP8 bitstream frame header at offset 20; dimensions at 26 and 28
    buf.writeUInt16LE(200, 26); // width (no scale bits set)
    buf.writeUInt16LE(100, 28); // height
    const r = imageSize(buf);
    assert.equal(r.fmt, 'webp');
    assert.equal(r.w, 200);
    assert.equal(r.h, 100);
  });

  // --- KTX2 ---
  it('detects KTX2 and reads dimensions', () => {
    const buf = Buffer.alloc(29);
    buf[0] = 0xab;
    buf.write('KTX', 1, 'ascii');
    // fill remaining identifier bytes arbitrarily
    buf.writeUInt32LE(512, 20); // width
    buf.writeUInt32LE(256, 24); // height
    const r = imageSize(buf);
    assert.equal(r.fmt, 'ktx2');
    assert.equal(r.w, 512);
    assert.equal(r.h, 256);
  });

  // --- Determinism ---
  it('is deterministic: same input always yields same output', () => {
    const buf = Buffer.alloc(25);
    buf.writeUInt32BE(0x89504e47, 0);
    buf.writeUInt32BE(0x0d0a1a0a, 4);
    buf.writeUInt32BE(13, 8);
    buf.write('IHDR', 12, 'ascii');
    buf.writeUInt32BE(100, 16);
    buf.writeUInt32BE(200, 20);
    const a = imageSize(buf);
    const b = imageSize(buf);
    assert.deepStrictEqual(a, b);
  });

  it('returns an object with exactly three keys: w, h, fmt', () => {
    const r = imageSize(null);
    assert.deepStrictEqual(Object.keys(r).sort(), ['fmt', 'h', 'w']);
  });

  it('fmt is always a non-empty string', () => {
    for (const input of [null, Buffer.alloc(0), Buffer.from([0xff, 0xd8])]) {
      const r = imageSize(input as Buffer | null);
      assert.equal(typeof r.fmt, 'string');
      assert.ok(r.fmt.length > 0);
    }
  });
});

// ---------------------------------------------------------------------------
// readGlb — structural / invariant tests via synthetic GLBs
// ---------------------------------------------------------------------------
describe('readGlb', () => {
  it('throws on non-GLB file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'glbtest-'));
    const p = join(dir, 'bad.glb');
    writeFileSync(p, Buffer.from('not a glb'));
    assert.throws(() => readGlb(p), /not a GLB/);
    unlinkSync(p);
  });

  it('throws on wrong glTF version', () => {
    const buf = Buffer.alloc(20);
    buf.writeUInt32LE(0x46546c67, 0);
    buf.writeUInt32LE(1, 4); // version 1
    buf.writeUInt32LE(20, 8);
    const dir = mkdtempSync(join(tmpdir(), 'glbtest-'));
    const p = join(dir, 'v1.glb');
    writeFileSync(p, buf);
    assert.throws(() => readGlb(p), /version is not 2/);
    unlinkSync(p);
  });

  it('throws when no JSON chunk present', () => {
    // Valid header but BIN chunk only
    const bin = Buffer.from([1, 2, 3, 4]);
    const total = 12 + 8 + 4;
    const buf = Buffer.alloc(total);
    buf.writeUInt32LE(0x46546c67, 0);
    buf.writeUInt32LE(2, 4);
    buf.writeUInt32LE(total, 8);
    buf.writeUInt32LE(4, 12);
    buf.writeUInt32LE(0x004e4942, 16); // BIN type
    bin.copy(buf, 20);
    const dir = mkdtempSync(join(tmpdir(), 'glbtest-'));
    const p = join(dir, 'nojs.glb');
    writeFileSync(p, buf);
    assert.throws(() => readGlb(p), /no JSON chunk/);
    unlinkSync(p);
  });

  it('reads an empty scene with zero tris', () => {
    const info = readGlbFromJson({ scene: 0, scenes: [{ nodes: [] }] });
    assert.equal(info.tris, 0);
    assert.equal(info.primitives, 0);
  });

  it('bytes is a positive finite number', () => {
    const info = readGlbFromJson({});
    assert.ok(Number.isFinite(info.bytes));
    assert.ok(info.bytes > 0);
  });

  it('tris and primitives are non-negative integers', () => {
    const info = readGlbFromJson({});
    assert.ok(Number.isInteger(info.tris) && info.tris >= 0);
    assert.ok(Number.isInteger(info.primitives) && info.primitives >= 0);
  });

  it('skins defaults to 0 when absent', () => {
    const info = readGlbFromJson({});
    assert.equal(info.skins, 0);
  });

  it('animations defaults to 0 when absent', () => {
    const info = readGlbFromJson({});
    assert.equal(info.animations, 0);
  });

  it('materials defaults to empty array when absent', () => {
    const info = readGlbFromJson({});
    assert.ok(Array.isArray(info.materials));
    assert.equal(info.materials.length, 0);
  });

  it('extensionsUsed defaults to empty array when absent', () => {
    const info = readGlbFromJson({});
    assert.ok(Array.isArray(info.extensionsUsed));
    assert.equal(info.extensionsUsed.length, 0);
  });

  it('extensionsRequired defaults to empty array when absent', () => {
    const info = readGlbFromJson({});
    assert.ok(Array.isArray(info.extensionsRequired));
    assert.equal(info.extensionsRequired.length, 0);
  });

  it('images defaults to empty array when absent', () => {
    const info = readGlbFromJson({});
    assert.ok(Array.isArray(info.images));
    assert.equal(info.images.length, 0);
  });

  it('counts triangles for a single triangle-list primitive', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 4 }] }],
      accessors: [{ count: 6 }], // 6 indices = 2 triangles
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 2);
    assert.equal(info.primitives, 1);
  });

  it('defaults to mode 4 (TRIANGLES) when mode is omitted', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0 }] }],
      accessors: [{ count: 9 }],
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 3);
  });

  it('counts triangle-strip primitives (mode 5)', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 5 }] }],
      accessors: [{ count: 5 }], // 5 - 2 = 3 triangles
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 3);
  });

  it('counts triangle-fan primitives (mode 6)', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 6 }] }],
      accessors: [{ count: 5 }], // 5 - 2 = 3 triangles
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 3);
  });

  it('returns 0 tris for unsupported primitive modes (e.g. POINTS=0)', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 0 }] }],
      accessors: [{ count: 100 }],
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 0);
  });

  it('returns 0 tris for LINES mode (1)', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 1 }] }],
      accessors: [{ count: 100 }],
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 0);
  });

  it('falls back to POSITION accessor when indices is absent', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ count: 12 }],
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 4); // 12 / 3
  });

  it('handles strip with fewer than 3 vertices gracefully', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0, mode: 5 }] }],
      accessors: [{ count: 2 }], // max(0, 2-2) = 0
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 0);
  });

  it('multiplies tris by instance count for EXT_mesh_gpu_instancing', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{
        mesh: 0,
        extensions: {
          EXT_mesh_gpu_instancing: { attributes: { TRANSLATION: 1 } },
        },
      }],
      meshes: [{ primitives: [{ indices: 0, mode: 4 }] }],
      accessors: [{ count: 3 }, { count: 10 }], // 1 tri * 10 instances
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 10);
  });

  it('counts skins when present', () => {
    const json = { skins: [{}, {}] };
    const info = readGlbFromJson(json);
    assert.equal(info.skins, 2);
  });

  it('counts animations when present', () => {
    const json = { animations: [{}] };
    const info = readGlbFromJson(json);
    assert.equal(info.animations, 1);
  });

  it('preserves extensionsUsed strings', () => {
    const json = { extensionsUsed: ['KHR_draco_mesh_compression', 'EXT_mesh_gpu_instancing'] };
    const info = readGlbFromJson(json);
    assert.deepStrictEqual(info.extensionsUsed, ['KHR_draco_mesh_compression', 'EXT_mesh_gpu_instancing']);
  });

  it('preserves extensionsRequired strings', () => {
    const json = { extensionsRequired: ['KHR_texture_basisu'] };
    const info = readGlbFromJson(json);
    assert.deepStrictEqual(info.extensionsRequired, ['KHR_texture_basisu']);
  });

  it('preserves materials array', () => {
    const mats = [{ emissiveFactor: [1, 0, 0] }];
    const json = { materials: mats };
    const info = readGlbFromJson(json);
    assert.equal(info.materials.length, 1);
    assert.deepStrictEqual(info.materials[0].emissiveFactor, [1, 0, 0]);
  });

  it('reads embedded PNG image from BIN chunk', () => {
    // Build a minimal PNG header inside the BIN chunk
    const png = Buffer.alloc(25);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(0x0d0a1a0a, 4);
    png.writeUInt32BE(13, 8);
    png.write('IHDR', 12, 'ascii');
    png.writeUInt32BE(64, 16);
    png.writeUInt32BE(32, 20);

    const json = {
      images: [{ bufferView: 0 }],
      bufferViews: [{ byteOffset: 0, byteLength: png.length }],
    };
    const info = readGlbFromJson(json, png);
    assert.equal(info.images.length, 1);
    assert.equal(info.images[0].fmt, 'png');
    assert.equal(info.images[0].w, 64);
    assert.equal(info.images[0].h, 32);
  });

  it('reports missing for image with no bufferView and no uri', () => {
    const json = { images: [{}] };
    const info = readGlbFromJson(json);
    assert.equal(info.images.length, 1);
    assert.equal(info.images[0].fmt, 'missing');
  });

  it('does not visit the same node twice (cycle protection)', () => {
    // Node 0 has child 1, node 1 has child 0 — cycle
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [
        { mesh: 0, children: [1] },
        { mesh: 0, children: [0] },
      ],
      meshes: [{ primitives: [{ indices: 0, mode: 4 }] }],
      accessors: [{ count: 3 }],
    };
    const info = readGlbFromJson(json);
    // Each node visited once → 1 tri each = 2 tris total
    assert.equal(info.tris, 2);
  });

  it('falls back to iterating all meshes when no scene graph', () => {
    const json = {
      meshes: [
        { primitives: [{ indices: 0, mode: 4 }] },
        { primitives: [{ indices: 1, mode: 4 }] },
      ],
      accessors: [{ count: 3 }, { count: 6 }],
    };
    const info = readGlbFromJson(json);
    assert.equal(info.tris, 3); // 1 + 2
    assert.equal(info.primitives, 2);
  });

  it('result object has exactly the expected keys', () => {
    const info = readGlbFromJson({});
    const keys = Object.keys(info).sort();
    assert.deepStrictEqual(keys, [
      'animations',
      'bytes',
      'extensionsRequired',
      'extensionsUsed',
      'images',
      'materials',
      'primitives',
      'skins',
      'tris',
    ]);
  });

  it('is deterministic: same GLB yields identical results', () => {
    const json = {
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ indices: 0 }] }],
      accessors: [{ count: 30 }],
    };
    const dir = mkdtempSync(join(tmpdir(), 'glbtest-'));
    const p = join(dir, 'det.glb');
    writeFileSync(p, buildGlb(json));
    const a = readGlb(p);
    const b = readGlb(p);
    assert.deepStrictEqual(a, b);
    unlinkSync(p);
  });
});
