// Phone storage (IndexedDB). Nothing here ever leaves the phone.
const DB_NAME = 'reelready';
let dbPromise = null;

export class StoreError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

const FULL_MSG = 'Your phone is out of space — delete old takes and try again.';

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        db.createObjectStore('profile');
        db.createObjectStore('scripts', { keyPath: 'id' });
        db.createObjectStore('takes', { keyPath: 'id' }).createIndex('scriptId', 'scriptId');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function wrap(err) {
  if (err instanceof StoreError) return err;
  if (err && err.name === 'QuotaExceededError') return new StoreError('FULL', FULL_MSG);
  return new StoreError('OTHER', 'Could not save on this phone. Please try again.');
}

async function run(storeName, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    let result;
    try {
      const tx = db.transaction(storeName, mode);
      const req = fn(tx.objectStore(storeName));
      if (req) req.onsuccess = () => { result = req.result; };
      tx.oncomplete = () => resolve(result);
      tx.onerror = () => reject(wrap(tx.error));
      tx.onabort = () => reject(wrap(tx.error));
    } catch (e) { reject(wrap(e)); }
  });
}

export const getProfile = async () => (await run('profile', 'readonly', s => s.get('me'))) ?? null;
export const saveProfile = p => run('profile', 'readwrite', s => s.put(p, 'me'));

export const saveScript = s => run('scripts', 'readwrite', st => st.put(s));
export const getScript = async id => (await run('scripts', 'readonly', s => s.get(id))) ?? null;
export const listScripts = async () =>
  ((await run('scripts', 'readonly', s => s.getAll())) || []).sort((a, b) => b.createdAt - a.createdAt);

export const saveTake = t => run('takes', 'readwrite', s => s.put(t));
export const getTake = async id => (await run('takes', 'readonly', s => s.get(id))) ?? null;
export const listTakes = async scriptId =>
  ((await run('takes', 'readonly', s => s.index('scriptId').getAll(scriptId))) || [])
    .sort((a, b) => b.createdAt - a.createdAt);
export async function updateTake(id, patch) {
  const t = await getTake(id);
  if (!t) throw new StoreError('OTHER', 'That take no longer exists.');
  await saveTake({ ...t, ...patch });
}
export const deleteTake = id => run('takes', 'readwrite', s => s.delete(id));

// Used by tests to start from an empty database.
export async function _reset() {
  if (dbPromise) { (await dbPromise).close(); dbPromise = null; }
  await new Promise(r => { const q = indexedDB.deleteDatabase(DB_NAME); q.onsuccess = q.onerror = q.onblocked = () => r(); });
}
