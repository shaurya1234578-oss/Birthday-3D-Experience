/* The outbox: messages that have not reached the database yet, kept in this browser (IndexedDB, files included) so that
   closing the page, losing the connection or the phone going to sleep never loses one. Each keeps its clientId, so a
   retry after the message did reach the server is recognised there and stored once. Removed only after the server says saved. */
const DB = 'moonchat-outbox';
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'key' });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }).catch(e => { dbP = null; throw e; });
  return dbP;
}
const done = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
async function store(mode) { return (await db()).transaction('items', mode).objectStore('items'); }

export const outbox = {
  /* { profileId, convId, clientId, createdAt, draft: { clientId, kind, body, replyTo, meta, files: [{ blob, kind, variant, ... }] } } */
  async put(item) { try { await done((await store('readwrite')).put({ ...item, key: item.profileId + ':' + item.clientId })); } catch (e) { console.error('outbox', e); } },
  async remove(profileId, clientId) { try { await done((await store('readwrite')).delete(profileId + ':' + clientId)); } catch (e) { console.error('outbox', e); } },
  async list(profileId, convId) {
    try { return ((await done((await store('readonly')).getAll())) || []).filter(x => x.profileId === profileId && x.convId === convId).sort((a, b) => a.createdAt.localeCompare(b.createdAt)); }
    catch (e) { console.error('outbox', e); return []; }
  },
};
