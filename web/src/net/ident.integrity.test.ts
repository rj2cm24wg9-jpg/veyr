import test from 'node:test';
import assert from 'node:assert/strict';
import {
  readIdent,
  writeIdent,
  randomSecret,
  ensureIdent,
  type KeyStore,
  type Ident,
} from './ident.ts';

function fakeStore(): KeyStore {
  const map = new Map<string, string>();
  return {
    getItem(key: string) { return map.get(key) ?? null; },
    setItem(key: string, value: string) { map.set(key, value); },
  };
}

// --- readIdent / writeIdent round-trip ---

test('readIdent returns null when store has no entry', () => {
  const store = fakeStore();
  assert.equal(readIdent(store, 'pk'), null);
});

test('writeIdent then readIdent round-trips an Ident', () => {
  const store = fakeStore();
  const ident: Ident = { id: 'player-1', secret: 'abc123' };
  writeIdent(store, 'pk', ident);
  const got = readIdent(store, 'pk');
  assert.deepEqual(got, ident);
});

test('readIdent with null store returns null', () => {
  assert.equal(readIdent(null, 'pk'), null);
});

test('writeIdent with null store does not throw', () => {
  assert.doesNotThrow(() => writeIdent(null, 'pk-null-write', { id: 'x', secret: 'y' }));
});

// --- malformed JSON ---

test('readIdent returns null for malformed JSON', () => {
  const store = fakeStore();
  store.setItem('pk', '{not valid json!!!');
  assert.equal(readIdent(store, 'pk'), null);
});

test('readIdent returns null when id is empty', () => {
  const store = fakeStore();
  store.setItem('pk', JSON.stringify({ id: '', secret: 's' }));
  assert.equal(readIdent(store, 'pk'), null);
});

test('readIdent returns null when secret is empty', () => {
  const store = fakeStore();
  store.setItem('pk', JSON.stringify({ id: 'i', secret: '' }));
  assert.equal(readIdent(store, 'pk'), null);
});

// --- randomSecret ---

test('randomSecret returns a 64-char lowercase hex string', () => {
  const s = randomSecret();
  assert.equal(s.length, 64);
  assert.match(s, /^[0-9a-f]{64}$/);
});

test('randomSecret returns unique values', () => {
  const a = randomSecret();
  const b = randomSecret();
  assert.notEqual(a, b);
});

// --- ensureIdent fresh registration ---

test('ensureIdent registers when store is empty', async () => {
  const store = fakeStore();
  let receivedSecret: string | undefined;
  const register = async (secret: string) => {
    receivedSecret = secret;
    return 'new-id';
  };

  const ident = await ensureIdent(store, 'pk-fresh', register);

  assert.equal(ident.id, 'new-id');
  assert.equal(typeof ident.secret, 'string');
  assert.equal(ident.secret, receivedSecret);
  // The ident should now be persisted
  assert.deepEqual(readIdent(store, 'pk-fresh'), ident);
});

// --- ensureIdent returns existing key ---

test('ensureIdent returns stored ident without registering', async () => {
  const store = fakeStore();
  const existing: Ident = { id: 'existing-id', secret: 'existing-secret' };
  writeIdent(store, 'pk-existing', existing);

  let called = false;
  const register = async (_s: string) => { called = true; return 'unused'; };

  const ident = await ensureIdent(store, 'pk-existing', register);
  assert.deepEqual(ident, existing);
  assert.equal(called, false);
});

// --- ensureIdent stale path ---

test('ensureIdent re-registers when current key matches stale', async () => {
  const store = fakeStore();
  const stale: Ident = { id: 'old-id', secret: 'old-secret' };
  writeIdent(store, 'pk-stale', stale);

  const register = async (_s: string) => 'fresh-id';

  const ident = await ensureIdent(store, 'pk-stale', register, stale);
  assert.equal(ident.id, 'fresh-id');
  assert.notEqual(ident.secret, stale.secret);
  assert.deepEqual(readIdent(store, 'pk-stale'), ident);
});

test('ensureIdent keeps current key when stale does not match', async () => {
  const store = fakeStore();
  const current: Ident = { id: 'cur-id', secret: 'cur-secret' };
  writeIdent(store, 'pk-current', current);
  const stale: Ident = { id: 'other-id', secret: 'other-secret' };

  let called = false;
  const register = async (_s: string) => { called = true; return 'unused'; };

  const ident = await ensureIdent(store, 'pk-current', register, stale);
  assert.deepEqual(ident, current);
  assert.equal(called, false);
});

// --- ensureIdent deduplicates concurrent registrations ---

test('ensureIdent deduplicates concurrent calls for the same key', async () => {
  // Use a unique storage key so the module-level pending map is clean.
  const uniqueKey = 'pk-dedup-' + randomSecret();
  const store = fakeStore();
  let registerCount = 0;
  const register = async (_s: string) => {
    registerCount++;
    return 'dedup-id';
  };

  const [a, b] = await Promise.all([
    ensureIdent(store, uniqueKey, register),
    ensureIdent(store, uniqueKey, register),
  ]);

  assert.equal(registerCount, 1);
  assert.deepEqual(a, b);
});
