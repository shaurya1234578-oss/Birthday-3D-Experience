/* Device-only preview backend.
   Used when no Supabase project is configured. Everything is kept in this browser (IndexedDB) and shared live between
   tabs of the same browser (BroadcastChannel), so both profiles can be tried side by side in two tabs.
   It does NOT reach another phone or computer, and the interface says so plainly. Same interface as backend/supabase.js. */
import { uid } from '../util.js';

const DB = 'moonchat-preview', VER = 1, CONV = 'preview-us';
const PROFILES = [
  { id: 'preview-sakshi', handle: 'sakshi', name: 'Sakshi' },
  { id: 'preview-shaurya', handle: 'shaurya', name: 'Shaurya' },
];

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VER);
    r.onupgradeneeded = () => {
      const d = r.result;
      const m = d.createObjectStore('messages', { keyPath: 'id' }); m.createIndex('conv', ['convId', 'createdAt']);
      d.createObjectStore('kv');          /* profiles, conversation, receipts, favourites */
      d.createObjectStore('blobs');       /* photos, doodles and voice notes */
    };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
/* the preview has no server, so its code screen is only for trying the look of it: a made-up code, never the real one */
const PREVIEW_CODE = '246810';
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export function createLocalBackend() {
  let bad = 0, waitTill = 0, lockedCb = null;
  let db = null, me = null, chan = null, handlers = null, hb = 0;
  const tab = uid(), seen = new Map(), urls = new Map();
  const store = (n, mode = 'readonly') => db.transaction(n, mode).objectStore(n);
  const kvGet = k => req(store('kv').get(k));
  const kvSet = (k, v) => req(store('kv', 'readwrite').put(v, k));
  const post = msg => { try { chan && chan.postMessage(msg); } catch (e) { /* a closed channel */ } };

  async function getProfile(id) { const p = PROFILES.find(x => x.id === id); const s = (await kvGet('profile:' + id)) || {}; return { ...p, ...s }; }
  async function putMsg(m) { await req(store('messages', 'readwrite').put(m)); post({ t: 'msg', m }); return m; }
  async function getMsg(id) { return req(store('messages').get(id)); }

  function onChan(e) {
    const d = e.data || {}; if (!handlers) return;
    if (d.t === 'msg') handlers.message && handlers.message(d.m);
    else if (d.t === 'receipt') handlers.receipt && handlers.receipt(d.r);
    else if (d.t === 'typing' && d.u !== me.id) handlers.typing && handlers.typing(d.u, d.on);
    else if (d.t === 'presence') { if (d.u !== me.id) { if (d.on) seen.set(d.u, Date.now()); else seen.delete(d.u); emitPresence(); } }
    else if (d.t === 'conv') handlers.conversation && handlers.conversation(d.c);
    else if (d.t === 'profile') handlers.profile && handlers.profile(d.p);
    else if (d.t === 'hello' && d.u !== me.id) { seen.set(d.u, Date.now()); emitPresence(); post({ t: 'presence', u: me.id, on: true }); }
  }
  function emitPresence() {
    const now = Date.now(), on = [...seen].filter(([, t]) => now - t < 11000).map(([u]) => u);
    handlers && handlers.presence && handlers.presence(on);
  }

  return {
    mode: 'local',
    needsAuth: false,
    async init() { db = await idb(); return true; },
    async profiles() { return Promise.all(PROFILES.map(p => getProfile(p.id))); },
    /* in the preview, choosing a profile is all it takes (this is not sign-in; the real backend asks for one) */
    warm() {},
    async unlock(pin) {
      await new Promise(r => setTimeout(r, 350));
      if (Date.now() < waitTill) return { ok: false, wait: Math.ceil((waitTill - Date.now()) / 1000) };
      if (pin === PREVIEW_CODE) { bad = 0; return { ok: true }; }
      bad++; if (bad >= 5) waitTill = Date.now() + 60e3;
      return { ok: false, wait: bad >= 5 ? 60 : 0 };
    },
    async resume() { return null; },
    async lock() { me = null; },
    set onLocked(f) { lockedCb = f; },
    expireNow() { if (lockedCb) lockedCb(); },
    async stillOpen() { return true; },
    async unread() { return null; },
    async identify(handle) { const p = PROFILES.find(x => x.handle === handle); me = await getProfile(p.id); return me; },
    get me() { return me; },
    async conversation() {
      const c = (await kvGet('conv')) || { id: CONV, title: 'Sakshi & Shaurya', settings: {}, memberIds: PROFILES.map(p => p.id) };
      return c;
    },
    async messages(convId, { before = null, limit = 50 } = {}) {
      const idx = store('messages').index('conv');
      const range = IDBKeyRange.bound([convId, ''], [convId, before || '￿'], false, !!before);
      const out = [];
      await new Promise((res, rej) => {
        const c = idx.openCursor(range, 'prev');
        c.onsuccess = () => { const cur = c.result; if (cur && out.length < limit) { out.push(cur.value); cur.continue(); } else res(); };
        c.onerror = () => rej(c.error);
      });
      return out.reverse();
    },
    async message(id) { return getMsg(id); },
    async send(convId, d, onProgress) {
      const atts = [];
      for (let i = 0; i < (d.files || []).length; i++) {
        const f = d.files[i], path = `${convId}/${d.clientId}/${i}`;
        await req(store('blobs', 'readwrite').put(f.blob, path));
        atts.push({ id: uid(), kind: f.kind, path, mime: f.mime || f.blob.type, size: f.blob.size, width: f.width || null, height: f.height || null,
          durationMs: f.durationMs || null, waveform: f.waveform || null, position: i });
        onProgress && onProgress((i + 1) / d.files.length);
      }
      const m = { id: uid(), clientId: d.clientId, convId, senderId: me.id, kind: d.kind, body: d.body || null, replyTo: d.replyTo || null, meta: d.meta || {},
        createdAt: new Date().toISOString(), editedAt: null, deletedAt: null, pinnedAt: null, pinnedBy: null, attachments: atts, reactions: [] };
      return putMsg(m);
    },
    async edit(id, body) { const m = await getMsg(id); if (!m || m.senderId !== me.id || m.deletedAt) throw new Error('Only your own messages can be edited'); m.body = body; m.editedAt = new Date().toISOString(); return putMsg(m); },
    async unsend(id) {
      const m = await getMsg(id); if (!m || m.senderId !== me.id) throw new Error('Only your own messages can be unsent');
      for (const a of m.attachments || []) await req(store('blobs', 'readwrite').delete(a.path));
      Object.assign(m, { body: null, meta: {}, attachments: [], reactions: [], deletedAt: new Date().toISOString(), pinnedAt: null, pinnedBy: null });
      return putMsg(m);
    },
    async react(id, emoji) {
      const m = await getMsg(id); if (!m || m.deletedAt) return m;
      m.reactions = (m.reactions || []).filter(r => r.userId !== me.id);
      if (emoji) m.reactions.push({ userId: me.id, emoji, createdAt: new Date().toISOString() });
      return putMsg(m);
    },
    async pin(id, on) { const m = await getMsg(id); if (!m || m.deletedAt) return m; m.pinnedAt = on ? new Date().toISOString() : null; m.pinnedBy = on ? me.id : null; return putMsg(m); },
    async favorites() { return new Set((await kvGet('fav:' + me.id)) || []); },
    async favorite(id, on) { const s = new Set((await kvGet('fav:' + me.id)) || []); on ? s.add(id) : s.delete(id); await kvSet('fav:' + me.id, [...s]); return s; },
    async pinned(convId) {
      const all = await this.messages(convId, { limit: 1e6 });
      return all.filter(m => m.pinnedAt && !m.deletedAt).sort((a, b) => b.pinnedAt.localeCompare(a.pinnedAt));
    },
    async search(convId, q) {
      const s = q.trim().toLowerCase(); if (!s) return [];
      const all = await this.messages(convId, { limit: 1e6 });
      return all.filter(m => !m.deletedAt && m.body && m.body.toLowerCase().includes(s)).reverse().slice(0, 60);
    },
    async media(convId) {
      const all = await this.messages(convId, { limit: 1e6 });
      return all.filter(m => !m.deletedAt && (m.kind === 'image' || m.kind === 'doodle')).reverse();
    },
    async receipts(convId) {
      return Promise.all(PROFILES.map(async p => ({ userId: p.id, ...((await kvGet(`rc:${convId}:${p.id}`)) || { deliveredAt: null, readAt: null }) })));
    },
    async mark(convId, { delivered, read }) {
      const k = `rc:${convId}:${me.id}`, r = (await kvGet(k)) || { deliveredAt: null, readAt: null };
      let ch = false;
      if (delivered && (!r.deliveredAt || delivered > r.deliveredAt)) { r.deliveredAt = delivered; ch = true; }
      if (read && (!r.readAt || read > r.readAt)) { r.readAt = read; ch = true; if (!r.deliveredAt || read > r.deliveredAt) r.deliveredAt = read; }
      if (ch) { await kvSet(k, r); post({ t: 'receipt', r: { userId: me.id, ...r } }); }
    },
    typing(convId, on) { post({ t: 'typing', u: me.id, on }); },
    async updateConversation(convId, patch) {
      const c = await this.conversation(); c.settings = { ...c.settings, ...patch }; await kvSet('conv', c); post({ t: 'conv', c }); return c;
    },
    async updateProfile(patch) {
      const s = (await kvGet('profile:' + me.id)) || {};
      if (patch.name) s.name = patch.name.slice(0, 40);
      if (patch.avatarBlob) { const path = `avatars/${me.id}/${Date.now()}`; await req(store('blobs', 'readwrite').put(patch.avatarBlob, path)); s.avatarPath = path; }
      await kvSet('profile:' + me.id, s); me = await getProfile(me.id); post({ t: 'profile', p: me }); return me;
    },
    async mediaUrl(path) {
      if (!path) return null;
      if (urls.has(path)) return urls.get(path);
      const b = await req(store('blobs').get(path)); if (!b) return null;
      const u = URL.createObjectURL(b); urls.set(path, u); return u;
    },
    async mediaBlob(path) { return req(store('blobs').get(path)); },
    subscribe(convId, h) {
      handlers = h;
      chan = new BroadcastChannel('moonchat-preview');
      chan.onmessage = onChan;
      post({ t: 'hello', u: me.id, tab });
      hb = setInterval(async () => {
        post({ t: 'presence', u: me.id, on: !document.hidden }); emitPresence();
        if (!document.hidden) { const s = (await kvGet('profile:' + me.id)) || {}; s.lastSeenAt = new Date().toISOString(); await kvSet('profile:' + me.id, s); }
      }, 4000);
      const bye = () => post({ t: 'presence', u: me.id, on: false });
      addEventListener('pagehide', bye);
      h.status && h.status('live');
      return () => { clearInterval(hb); bye(); removeEventListener('pagehide', bye); try { chan.close(); } catch (e) { /* closed */ } chan = null; handlers = null; };
    },
    async signOut() { me = null; },
  };
}
