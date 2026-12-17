import 'fake-indexeddb/auto';
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../app/js/store.js';

beforeEach(async () => { await store._reset(); });

test('profile round-trips', async () => {
  assert.equal(await store.getProfile(), null);
  await store.saveProfile({ name: 'Sam', niche: 'Realtor', city: 'Calgary', accessCode: 'x' });
  assert.equal((await store.getProfile()).city, 'Calgary');
});

test('listTakes returns only that script, newest first', async () => {
  await store.saveTake({ id: 'a', scriptId: 's1', createdAt: 1 });
  await store.saveTake({ id: 'b', scriptId: 's1', createdAt: 3 });
  await store.saveTake({ id: 'c', scriptId: 's2', createdAt: 2 });
  assert.deepEqual((await store.listTakes('s1')).map(t => t.id), ['b', 'a']);
});

test('updateTake merges and deleteTake removes', async () => {
  await store.saveTake({ id: 'a', scriptId: 's1', createdAt: 1 });
  await store.updateTake('a', { score: 90 });
  const t = await store.getTake('a');
  assert.equal(t.score, 90);
  assert.equal(t.scriptId, 's1');
  await store.deleteTake('a');
  assert.equal(await store.getTake('a'), null);
});

test('scripts round-trip', async () => {
  await store.saveScript({ id: 's1', topic: 't', createdAt: 1 });
  assert.equal((await store.getScript('s1')).topic, 't');
  assert.equal((await store.listScripts()).length, 1);
});

test('full phone storage gives a clear FULL error', async () => {
  const orig = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); };
  try {
    await assert.rejects(store.saveTake({ id: 'z', scriptId: 's1', createdAt: 1 }), e =>
      e.code === 'FULL' && e.message === 'Your phone is out of space — delete old takes and try again.');
  } finally { IDBObjectStore.prototype.put = orig; }
});
