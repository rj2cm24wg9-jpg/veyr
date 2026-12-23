import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { semitonesToRate, ShuffleBag } from './sfxPlayer.ts';

// ---------------------------------------------------------------------------
// semitonesToRate
// ---------------------------------------------------------------------------
describe('semitonesToRate', () => {
  it('returns 1 for 0 semitones', () => {
    assert.equal(semitonesToRate(0), 1);
  });

  it('returns 2 for +12 semitones (one octave up)', () => {
    assert.equal(semitonesToRate(12), 2);
  });

  it('returns 0.5 for -12 semitones (one octave down)', () => {
    assert.equal(semitonesToRate(-12), 0.5);
  });

  it('returns 4 for +24 semitones (two octaves up)', () => {
    assert.equal(semitonesToRate(24), 4);
  });

  it('returns 0.25 for -24 semitones (two octaves down)', () => {
    assert.equal(semitonesToRate(-24), 0.25);
  });

  it('returns Math.pow(2, 1/12) for +1 semitone', () => {
    assert.equal(semitonesToRate(1), Math.pow(2, 1 / 12));
  });

  it('returns Math.pow(2, -1/12) for -1 semitone', () => {
    assert.equal(semitonesToRate(-1), Math.pow(2, -1 / 12));
  });

  it('returns Math.pow(2, 7/12) for +7 semitones (perfect fifth)', () => {
    assert.equal(semitonesToRate(7), Math.pow(2, 7 / 12));
  });

  it('handles fractional semitones (0.5)', () => {
    assert.equal(semitonesToRate(0.5), Math.pow(2, 0.5 / 12));
  });

  it('is strictly monotonically increasing', () => {
    const values = [];
    for (let s = -24; s <= 24; s++) {
      values.push(semitonesToRate(s));
    }
    for (let i = 1; i < values.length; i++) {
      assert.ok(values[i] > values[i - 1], `rate at semitone ${i - 25} should be < rate at ${i - 24}`);
    }
  });

  it('all results are positive', () => {
    for (let s = -48; s <= 48; s++) {
      assert.ok(semitonesToRate(s) > 0, `semitone ${s} should yield positive rate`);
    }
  });

  it('+n and -n are reciprocals', () => {
    for (const n of [1, 3, 6, 12, 17]) {
      const product = semitonesToRate(n) * semitonesToRate(-n);
      assert.ok(Math.abs(product - 1) < 1e-12, `product for ±${n} should be 1, got ${product}`);
    }
  });
});

// ---------------------------------------------------------------------------
// ShuffleBag
// ---------------------------------------------------------------------------
describe('ShuffleBag', () => {
  /** Deterministic seeded random via simple LCG. */
  function makeRandom(seed: number): () => number {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  }

  it('singleton bag always returns 0', () => {
    const bag = new ShuffleBag(1, Math.random);
    for (let i = 0; i < 20; i++) {
      assert.equal(bag.next(), 0);
    }
  });

  it('n=0 bag always returns 0', () => {
    // n <= 1 branch: returns 0
    const bag = new ShuffleBag(0, Math.random);
    for (let i = 0; i < 10; i++) {
      assert.equal(bag.next(), 0);
    }
  });

  it('exhausts all indices before repeating (n=3)', () => {
    const bag = new ShuffleBag(3, makeRandom(42));
    const first = new Set<number>();
    for (let i = 0; i < 3; i++) first.add(bag.next());
    assert.equal(first.size, 3, 'first cycle should contain all 3 indices');

    const second = new Set<number>();
    for (let i = 0; i < 3; i++) second.add(bag.next());
    assert.equal(second.size, 3, 'second cycle should also contain all 3 indices');
  });

  it('exhausts all indices before repeating (n=6)', () => {
    const bag = new ShuffleBag(6, makeRandom(99));
    const cycle = new Set<number>();
    for (let i = 0; i < 6; i++) cycle.add(bag.next());
    assert.equal(cycle.size, 6);
  });

  it('never repeats the same value across cycle boundary', () => {
    const rng = makeRandom(7);
    const bag = new ShuffleBag(4, rng);
    let prev = bag.next();
    // run through many cycles
    for (let i = 1; i < 4 * 20; i++) {
      const cur = bag.next();
      if (i % 4 === 0) {
        // cycle boundary: cur is first of new cycle, prev was last of old
        assert.notEqual(cur, prev, `repeat at boundary, iteration ${i}`);
      }
      prev = cur;
    }
  });

  it('returns only valid indices in range [0, n)', () => {
    const bag = new ShuffleBag(5, makeRandom(123));
    for (let i = 0; i < 50; i++) {
      const v = bag.next();
      assert.ok(v >= 0 && v < 5, `index ${v} out of range`);
      assert.equal(v, Math.floor(v), 'index should be integer');
    }
  });

  it('n=2 alternates without immediate repeats across boundaries', () => {
    const bag = new ShuffleBag(2, makeRandom(1));
    let prev = -1;
    for (let i = 0; i < 40; i++) {
      const cur = bag.next();
      assert.notEqual(cur, prev, `immediate repeat at step ${i}`);
      prev = cur;
    }
  });

  it('different seeds produce different orderings', () => {
    const seq1: number[] = [];
    const seq2: number[] = [];
    const bag1 = new ShuffleBag(8, makeRandom(1));
    const bag2 = new ShuffleBag(8, makeRandom(999));
    for (let i = 0; i < 8; i++) {
      seq1.push(bag1.next());
      seq2.push(bag2.next());
    }
    // Extremely unlikely to be identical with different seeds
    const same = seq1.every((v, i) => v === seq2[i]);
    assert.ok(!same, 'two different seeds should (almost certainly) produce different orderings');
  });

  it('large bag (n=100) exhausts all indices per cycle', () => {
    const bag = new ShuffleBag(100, makeRandom(55));
    const cycle = new Set<number>();
    for (let i = 0; i < 100; i++) cycle.add(bag.next());
    assert.equal(cycle.size, 100);
  });

  it('multiple full cycles all contain every index (n=5, 10 cycles)', () => {
    const bag = new ShuffleBag(5, makeRandom(77));
    for (let c = 0; c < 10; c++) {
      const cycle = new Set<number>();
      for (let i = 0; i < 5; i++) cycle.add(bag.next());
      assert.equal(cycle.size, 5, `cycle ${c} incomplete`);
    }
  });

  it('no immediate repeat even with adversarial constant random returning 0', () => {
    // random always returns 0 → shuffle is identity [0,1,2,…]
    const bag = new ShuffleBag(3, () => 0);
    let prev = -1;
    // 3 full cycles = 9 draws; boundary fix should prevent repeats
    for (let i = 0; i < 9; i++) {
      const cur = bag.next();
      assert.notEqual(cur, prev, `immediate repeat at step ${i} with constant-zero random`);
      prev = cur;
    }
  });

  it('no immediate repeat with random returning 0.999…', () => {
    const bag = new ShuffleBag(3, () => 0.999999999);
    let prev = -1;
    for (let i = 0; i < 9; i++) {
      const cur = bag.next();
      assert.notEqual(cur, prev, `immediate repeat at step ${i} with near-one random`);
      prev = cur;
    }
  });
});
