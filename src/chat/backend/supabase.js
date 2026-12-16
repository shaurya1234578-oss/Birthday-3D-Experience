/* Supabase backend: Postgres for messages, Realtime for live updates, typing and presence, Storage for photos, doodles and voice.
   Only the project URL and its public (publishable / anon) key reach the browser, as intended; every row and file is protected
   by the row-level security in supabase/migrations.

   No login screen: the browser signs in silently as an anonymous Supabase user, and becomes Sakshi's or Shaurya's device only
   after redeeming a personal pairing link once (the database checks it; the card tapped on the profile screen proves nothing).
   The session is kept in this browser's storage and refreshed on its own.

   That session opens nothing by itself: the private code does. unlock() sends it to the database (dm_unlock), which compares it
   with a salted hash and opens this device's session there for a while. Until then, and after lock() or when the time is up,
   the database refuses every message, file and live update to this device. The code is never kept anywhere in the browser. */
import { createClient } from '@supabase/supabase-js';
import { uid } from '../util.js';

const BUCKET_OF = { image: 'chat-images', voice: 'chat-voice', doodle: 'chat-doodles', drawing: 'chat-doodles', avatar: 'chat-files' };
const SEL = '*, attachments:message_attachments(*), reactions:message_reactions(user_id, emoji, created_at)';
const ext = m => (/jpeg/.test(m) ? 'jpg' : /png/.test(m) ? 'png' : /webp/.test(m) ? 'webp' : /gif/.test(m) ? 'gif' : /hei[cf]/.test(m) ? 'heic'
  : /mp4|m4a|aac/.test(m) ? 'm4a' : /webm/.test(m) ? 'webm' : /ogg/.test(m) ? 'ogg' : /mpeg/.test(m) ? 'mp3' : /wav/.test(m) ? 'wav' : /json/.test(m) ? 'json' : 'bin');
const full = a => a.bucket + '/' + a.storage_path;                    /* "bucket/path": the app passes it back to mediaUrl() */

/* the files of a message: what is shown (one per position), with the original photo and the doodle's drawing beside it */
function atts(list) {
  const rows = (list || []).slice().sort((a, b) => a.position - b.position);
  const shown = rows.filter(a => a.variant === 'display');
  return shown.map(a => {
    const orig = rows.find(o => o.position === a.position && o.variant === 'original');
    const src = rows.find(o => o.position === a.position && o.variant === 'source');
    return { id: a.id, kind: a.media_type, path: full(a), originalPath: orig ? full(orig) : null, sourcePath: src ? full(src) : null,
      mime: a.mime, size: a.file_size, width: a.width, height: a.height, durationMs: a.duration_ms, waveform: a.waveform, position: a.position };
  });
}
export const toMsg = r => ({
  id: r.id, clientId: r.client_id, convId: r.conversation_id, senderId: r.sender_id, kind: r.message_type, body: r.content, replyTo: r.reply_to_message_id,
  meta: r.meta || {}, createdAt: r.created_at, updatedAt: r.updated_at, editedAt: r.edited_at, deletedAt: r.deleted_at, pinnedAt: r.pinned_at, pinnedBy: r.pinned_by,
  deliveryStatus: r.delivery_status, attachments: atts(r.attachments), files: (r.attachments || []).map(a => ({ bucket: a.bucket, path: a.storage_path })),
  reactions: (r.reactions || []).map(x => ({ userId: x.user_id, emoji: x.emoji, createdAt: x.created_at })),
});
const toProfile = p => ({ id: p.id, handle: p.handle, name: p.display_name, avatarPath: p.avatar_url, lastSeenAt: p.last_seen_at, deviceId: p.device_id });

/* the secret of a pairing link: "...#pair=SECRET", "?pair=SECRET" or the secret alone */
export function pairSecret(s) {
  const t = String(s || '').trim(), m = t.match(/[#?&]pair=([A-Za-z0-9_-]{32,200})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{32,200}$/.test(t) ? t : null;
}
function deviceId() {
  try { let d = localStorage.getItem('moonchat-device'); if (!d) { d = 'dev-' + uid(); localStorage.setItem('moonchat-device', d); } return d; }
  catch (e) { return 'dev-' + uid(); }
}
function deviceLabel() {
  const u = navigator.userAgent || '';
  const os = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android phone'
    : /Macintosh|Mac OS X/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows computer' : /Linux/.test(u) ? 'Linux computer' : 'Device';
  const br = /Instagram/.test(u) ? 'Instagram' : /FBAN|FBAV/.test(u) ? 'Facebook' : /EdgA?\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera'
    : /SamsungBrowser/.test(u) ? 'Samsung Internet' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /FxiOS|Firefox\//.test(u) ? 'Firefox' : /Safari\//.test(u) ? 'Safari' : 'browser';
  return `${os} · ${br}`;
}
const transient = code => !code || /^(PGRST301|08|57|53)/.test(code);    /* connection, timeout, overload: worth retrying */

export function createSupabaseBackend({ url, anonKey }) {
  const sb = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'moonchat-auth' },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  let me = null, session = null, ch = null, justPaired = false, pairError = null;
  let until = 0, untilT = 0, beatT = 0, lockP = null, sessionP = null;      /* the code session: open until this moment (the database's word) */
  const signed = new Map();                /* "bucket/path" -> { url, until } */
  const seenAt = new Map();                /* message id -> updated_at this device already has */
  const fail = (r, what) => {
    if (r.error) { const e = new Error(r.error.message || what); e.cause = r.error; e.code = r.error.code; e.permanent = !transient(r.error.code); throw e; }
    return r.data;
  };
  const note = m => { if (m) seenAt.set(m.id, m.updatedAt); return m; };
  const split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };

  async function ensureSession() {
    if (session) return session;
    const { data } = await sb.auth.getSession();
    if (data.session) { session = data.session; return session; }
    const r = await (sessionP || (sessionP = sb.auth.signInAnonymously().finally(() => { sessionP = null; })));
    if (r.error) { const e = new Error(/anonymous/i.test(r.error.message) ? 'Anonymous sign-ins are turned off for this project.' : r.error.message); e.cause = r.error; throw e; }
    session = r.data.session; return session;
  }
  /* the code session on the database's clock: kept open while the chat is in use, and closed here the moment it runs out */
  let onLocked = null;
  function setLeft(sec) {
    clearTimeout(untilT); until = sec > 0 ? Date.now() + sec * 1000 : 0;
    if (sec > 0) untilT = setTimeout(expire, sec * 1000);
  }
  function expire() { clearTimeout(untilT); clearInterval(beatT); until = 0; signed.clear(); if (onLocked) onLocked(); }
  async function keepalive() {                                   /* true while open; an unanswered question changes nothing */
    if (!until) return false;
    const r = await sb.rpc('dm_keepalive');
    if (r.error) return true;
    if (!until) return false;
    if (r.data > 0) { setLeft(r.data); return true; }
    expire(); return false;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden || !until) return; if (Date.now() >= until) expire(); else keepalive(); });
  addEventListener('pageshow', e => { if (e.persisted && until) expire(); });
  /* leaving the page closes the session too (best effort: if this request is lost, the session ends by itself) */
  addEventListener('pagehide', () => {
    if (!until || !session) return;
    try { fetch(url + '/rest/v1/rpc/dm_lock', { method: 'POST', keepalive: true, headers: { apikey: anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => {}); } catch (e) { /* old browser */ }
  });
  async function whoami() {
    if (!session) return null;
    const p = fail(await sb.rpc('whoami'), 'Could not read this device');
    me = p ? toProfile(p) : null; return me;
  }
  async function signedUrl(path) {
    const c = signed.get(path); if (c && c.until > Date.now() + 60e3) return c.url;
    const [bucket, p] = split(path);
    const u = fail(await sb.storage.from(bucket).createSignedUrl(p, 3600), 'Could not open the file').signedUrl;
    signed.set(path, { url: u, until: Date.now() + 3600e3 }); return u;
  }
  /* uploads with real progress (fetch has none): the storage REST endpoint, this device's own session, retry-safe (upsert) */
  async function upload(bucket, path, blob, contentType, onProgress) {
    await ensureSession();
    const { data } = await sb.auth.getSession(); const token = data.session.access_token;
    await new Promise((res, rej) => {
      const x = new XMLHttpRequest();
      x.open('POST', `${url}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`);
      x.setRequestHeader('Authorization', 'Bearer ' + token); x.setRequestHeader('apikey', anonKey);
      x.setRequestHeader('x-upsert', 'true'); x.setRequestHeader('Content-Type', contentType); x.setRequestHeader('Cache-Control', 'max-age=31536000');
      x.upload.onprogress = e => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
      x.onload = () => {
        if (x.status >= 200 && x.status < 300) return res();
        let m = 'Upload failed'; try { const j = JSON.parse(x.responseText); m = j.message || j.error || m; } catch (e) { /* not JSON */ }
        const e = new Error(/size|too large|413/i.test(m + x.status) ? 'That file is too large to send' : /mime|type/i.test(m) ? 'That kind of file cannot be sent' : m);
        e.permanent = x.status >= 400 && x.status < 500 && x.status !== 408 && x.status !== 429; rej(e);
      };
      x.onerror = () => rej(new Error('Upload failed: no connection'));
      x.ontimeout = () => rej(new Error('Upload timed out'));
      x.timeout = 180000;
      x.send(blob);
    });
  }

  return {
    mode: 'supabase',
    async init() {
      const { data } = await sb.auth.getSession();
      session = data.session || null;
      sb.auth.onAuthStateChange((_e, s) => { session = s || null; if (!s) me = null; });
      if (session) await this.lock();                  /* anything a reload left open is closed: the code is asked every time */
      return true;
    },
    /* ---- the private code ---- */
    warm() { ensureSession().catch(() => {}); },        /* the invisible sign-in, started at the first digit so the answer comes quickly */
    /* { ok } or { ok: false, wait: seconds }; throws only when the server cannot be reached */
    async unlock(pin) {
      await ensureSession(); if (lockP) await lockP;
      const r = await sb.rpc('dm_unlock', { p_pin: pin });
      if (r.error) throw new Error('The server could not be reached');
      const d = r.data || {};
      if (!d.ok) return { ok: false, wait: d.wait || 0 };
      setLeft(d.left); clearInterval(beatT); beatT = setInterval(() => { if (!document.hidden) keepalive(); }, 60e3);
      return { ok: true };
    },
    /* after the code: who this device is (and a personal link that was opened, if any) */
    async resume() {
      let pending = null; try { pending = sessionStorage.getItem('mc-pair'); sessionStorage.removeItem('mc-pair'); } catch (e) { /* private mode */ }
      if (pending) {
        try { await this.pair(pending); justPaired = true; }
        catch (e) { pairError = e; console.error(e); }
      }
      if (!me) await whoami();
      return me;
    },
    lock() {
      clearTimeout(untilT); clearInterval(beatT); until = 0; me = null; signed.clear();
      const p = lockP = Promise.resolve(sb.rpc('dm_lock')).then(() => {}, () => {}).finally(() => { if (lockP === p) lockP = null; });
      return p;
    },
    set onLocked(f) { onLocked = f; },
    stillOpen: keepalive,
    async unread() { const r = await sb.rpc('dm_unread'); return r.error ? null : r.data; },
    get me() { return me; },
    get paired() { return !!me; },
    /* once, right after a pairing link was used: the app goes straight into the chat (or explains what went wrong) */
    takePairing() { const r = { paired: justPaired, error: pairError }; justPaired = false; pairError = null; return r; },
    async pair(linkOrSecret) {
      const secret = pairSecret(linkOrSecret);
      if (!secret) throw new Error('That does not look like a pairing link.');
      await ensureSession();
      const r = await sb.rpc('pair_device', { p_token: secret, p_device: deviceId(), p_label: deviceLabel(), p_user_agent: navigator.userAgent.slice(0, 400) });
      if (r.error) throw new Error(/not valid/i.test(r.error.message) ? 'This link is not valid any more. Ask for a new one.' : /fetch|network|load failed/i.test(r.error.message) ? 'Could not reach the chat’s server. Check your connection.' : r.error.message);
      me = toProfile(r.data);
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* not offered */ }
      return me;
    },
    /* tap to enter: this device becomes Sakshi's or Shaurya's (switching later is allowed); the database sets the sender of every message from it */
    async claim(handle) {
      await ensureSession();
      const r = await sb.rpc('claim_profile', { p_handle: handle, p_device: deviceId(), p_label: deviceLabel(), p_user_agent: navigator.userAgent.slice(0, 400) });
      if (r.error) throw new Error(/fetch|network|load failed/i.test(r.error.message) ? 'Could not reach the chat’s server. Check your connection and try again.' : /rate limit/i.test(r.error.message) ? 'Too many tries right now. Please wait a few minutes.' : r.error.message);
      me = toProfile(r.data);
      try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) { /* not offered */ }
      return me;
    },
    async identify() { return me || whoami(); },
    async deviceLink() {
      const tok = fail(await sb.rpc('create_device_link'), 'Could not make a link');
      return `${location.origin}${location.pathname}#pair=${tok}`;
    },
    async devices() {
      return fail(await sb.rpc('my_devices'), 'Could not list devices').map(d => ({ id: d.id, label: d.label || 'Device', createdAt: d.created_at, lastActiveAt: d.last_active_at, current: d.this_device }));
    },
    async removeDevice(id) { fail(await sb.rpc('revoke_device', { p_device: id }), 'Could not remove the device'); },
    async unlink() {
      if (me && me.deviceId) { try { fail(await sb.rpc('revoke_device', { p_device: me.deviceId }), 'Could not unlink'); } catch (e) { console.error(e); } }
      await sb.auth.signOut(); me = null; session = null;
    },
    async profiles() { return fail(await sb.from('profiles').select('*'), 'Could not load profiles').map(toProfile); },
    async conversation() {
      const r = fail(await sb.from('conversations').select('id, title, settings, conversation_members(profile_id)').order('created_at').limit(1), 'Could not open the conversation');
      if (!r.length) throw new Error('This device is not part of the conversation.');
      const c = r[0]; return { id: c.id, title: c.title, settings: c.settings || {}, memberIds: (c.conversation_members || []).map(m => m.profile_id) };
    },
    async messages(convId, { before = null, limit = 50 } = {}) {
      let q = sb.from('messages').select(SEL).eq('conversation_id', convId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(limit);
      if (before) q = q.lt('created_at', before);
      return fail(await q, 'Could not load messages').map(toMsg).map(note).reverse();
    },
    async message(id) { const r = fail(await sb.from('messages').select(SEL).eq('id', id).maybeSingle(), 'Could not load the message'); return r ? note(toMsg(r)) : null; },
    /* files first (each to its own private bucket), then the message, in one database transaction that checks the files are there.
       A retry reuses the same clientId and paths, so nothing is stored twice. If the database refuses the message for good,
       the files just uploaded are removed again. */
    async send(convId, d, onProgress) {
      const files = d.files || [], list = [], total = files.reduce((n, f) => n + f.blob.size, 0) || 1;
      let done = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i], mime = f.mime || f.blob.type, bucket = BUCKET_OF[f.kind], variant = f.variant || 'display', pos = f.position != null ? f.position : i;
        const path = `${convId}/${me.id}/${d.clientId}/${pos}${variant === 'original' ? '-original' : variant === 'source' ? '-drawing' : ''}.${ext(mime)}`;
        if (!f.uploaded) {
          try { await upload(bucket, path, f.blob, mime, p => onProgress && onProgress(Math.min(0.97, (done + p * f.blob.size) / total))); }
          catch (e) { if (e.permanent && !(await keepalive())) { e.permanent = false; e.locked = true; } throw e; }
          f.uploaded = true;
        }
        done += f.blob.size; onProgress && onProgress(Math.min(0.97, done / total));
        const att = { bucket, storage_path: path, media_type: f.kind, variant, mime, file_size: f.blob.size, position: pos };
        if (f.width) att.width = Math.round(f.width); if (f.height) att.height = Math.round(f.height);
        if (f.durationMs) att.duration_ms = Math.round(f.durationMs);
        if (Array.isArray(f.waveform) && f.waveform.length) att.waveform = f.waveform.slice(0, 128).map(v => Math.round(v * 1000) / 1000);
        list.push(att);
      }
      const r = await sb.rpc('send_message', { p_conversation: convId, p_client_id: d.clientId, p_kind: d.kind, p_body: d.body || null,
        p_reply_to: d.replyTo || null, p_meta: d.meta || {}, p_attachments: list });
      if (r.error) {
        const e = new Error(r.error.message || 'Message not sent'); e.permanent = !transient(r.error.code);
        if (e.permanent && !(await keepalive())) { e.permanent = false; e.locked = true; throw e; }      /* the time ran out: it waits for the code */
        if (e.permanent && list.length) {
          const by = {}; list.forEach(a => (by[a.bucket] = by[a.bucket] || []).push(a.storage_path));
          for (const b in by) await sb.storage.from(b).remove(by[b]).catch(() => {});
          files.forEach(f => { f.uploaded = false; });
        }
        throw e;
      }
      onProgress && onProgress(1);
      return this.message(r.data);
    },
    async edit(id, body) { fail(await sb.from('messages').update({ content: body }).eq('id', id), 'Could not edit'); return this.message(id); },
    async unsend(id) {
      const m = await this.message(id);
      if (m && m.files.length) {
        const by = {}; m.files.forEach(a => (by[a.bucket] = by[a.bucket] || []).push(a.path));
        for (const b in by) await sb.storage.from(b).remove(by[b]);
      }
      fail(await sb.rpc('unsend_message', { p_message: id }), 'Could not unsend'); return this.message(id);
    },
    async react(id, emoji) { fail(await sb.rpc('set_reaction', { p_message: id, p_emoji: emoji || null }), 'Reaction failed'); return this.message(id); },
    async pin(id, on) { fail(await sb.rpc('set_pin', { p_message: id, p_on: !!on }), 'Could not pin'); return this.message(id); },
    async pinned(convId) {
      return fail(await sb.from('messages').select(SEL).eq('conversation_id', convId).not('pinned_at', 'is', null).is('deleted_at', null)
        .order('pinned_at', { ascending: false }).limit(50), 'Could not load pins').map(toMsg);
    },
    async favorites() { return new Set(fail(await sb.from('message_favorites').select('message_id'), 'Could not load starred').map(r => r.message_id)); },
    async favorite(id, on) {
      if (on) fail(await sb.from('message_favorites').upsert({ user_id: me.id, message_id: id }), 'Could not star');
      else fail(await sb.from('message_favorites').delete().eq('user_id', me.id).eq('message_id', id), 'Could not unstar');
      return this.favorites();
    },
    async search(convId, q) {
      const s = q.trim().replace(/[%_\\]/g, c => '\\' + c); if (!s) return [];
      return fail(await sb.from('messages').select(SEL).eq('conversation_id', convId).is('deleted_at', null).ilike('content', `%${s}%`)
        .order('created_at', { ascending: false }).limit(60), 'Search failed').map(toMsg);
    },
    async media(convId) {
      return fail(await sb.from('messages').select(SEL).eq('conversation_id', convId).in('message_type', ['image', 'doodle']).is('deleted_at', null)
        .order('created_at', { ascending: false }).limit(200), 'Could not load media').map(toMsg);
    },
    async receipts(convId) {
      return fail(await sb.from('read_receipts').select('*').eq('conversation_id', convId), 'Could not load receipts')
        .map(r => ({ userId: r.user_id, deliveredAt: r.delivered_at, readAt: r.read_at }));
    },
    async mark(convId, { delivered, read }) {
      fail(await sb.rpc('mark_receipt', { p_conversation: convId, p_delivered: delivered || null, p_read: read || null }), 'Receipt failed');
    },
    typing(convId, on) { if (ch) ch.send({ type: 'broadcast', event: 'typing', payload: { u: me.id, on } }); },
    async updateConversation(convId, patch) {
      const c = await this.conversation(), settings = { ...c.settings, ...patch };
      fail(await sb.from('conversations').update({ settings }).eq('id', convId), 'Could not save the theme'); return { ...c, settings };
    },
    async updateProfile(patch) {
      const row = {};
      if (patch.name) row.display_name = patch.name.slice(0, 40);
      if (patch.avatarBlob) {
        const c = await this.conversation(), path = `${c.id}/${me.id}/avatar-${uid()}.jpg`;
        await upload('chat-files', path, patch.avatarBlob, 'image/jpeg');
        row.avatar_url = 'chat-files/' + path;
      }
      fail(await sb.from('profiles').update(row).eq('id', me.id), 'Could not save your profile');
      await whoami(); return me;
    },
    mediaUrl: signedUrl,
    async mediaBlob(path) { const [b, p] = split(path); return fail(await sb.storage.from(b).download(p), 'Download failed'); },
    subscribe(convId, h) {
      let alive = true, beat = 0, wasLive = false;
      const touch = () => sb.rpc('touch_device').then(() => {}, () => {});
      const refetch = async id => { try { const m = await this.message(id); if (m && alive) h.message(m); } catch (e) { /* comes with the next change */ } };
      ch = sb.channel('conv:' + convId, { config: { private: true, presence: { key: me.id }, broadcast: { self: false } } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + convId }, p => {
          const r = p.new && p.new.id ? p.new : null; if (!r) return;
          /* a new text or sticker arrives whole; a receipt only moves delivery_status (updated_at stays); anything else
             (files, an edit, a reaction, a pin, an unsend) is read back whole, files and reactions included */
          if (p.eventType === 'INSERT' && (r.message_type === 'text' || r.message_type === 'sticker')) h.message(note(toMsg({ ...r, attachments: [], reactions: [] })));
          else if (p.eventType === 'UPDATE' && seenAt.get(r.id) === r.updated_at) {
            const m = toMsg({ ...r, attachments: [], reactions: [] }); delete m.attachments; delete m.reactions; delete m.files; h.message(m, { partial: true });
          } else refetch(r.id);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'read_receipts', filter: 'conversation_id=eq.' + convId }, p => {
          const r = p.new; if (r && r.user_id) h.receipt({ userId: r.user_id, deliveredAt: r.delivered_at, readAt: r.read_at });
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations', filter: 'id=eq.' + convId }, p => {
          if (p.new) h.conversation && h.conversation({ id: p.new.id, title: p.new.title, settings: p.new.settings || {} });
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, p => { if (p.new) h.profile && h.profile(toProfile(p.new)); })
        .on('broadcast', { event: 'typing' }, ({ payload }) => { if (payload && payload.u !== me.id) h.typing(payload.u, !!payload.on); })
        .on('presence', { event: 'sync' }, () => {
          const st = ch.presenceState(); h.presence(Object.keys(st).filter(k => k !== me.id && st[k].some(x => !x.away)));
        });
      ch.subscribe(async status => {
        if (!alive) return;
        if (status === 'SUBSCRIBED') {
          h.status('live');
          await ch.track({ at: Date.now(), away: document.hidden });
          h.resync && h.resync();      /* catch up on anything sent while connecting, or during a drop */
          wasLive = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') h.status('offline');
      });
      const vis = () => { if (ch) ch.track({ at: Date.now(), away: document.hidden }).catch(() => {}); touch(); if (!document.hidden && wasLive) h.resync && h.resync(); };
      document.addEventListener('visibilitychange', vis);
      touch(); beat = setInterval(() => { if (!document.hidden) touch(); }, 60e3);
      return () => { alive = false; clearInterval(beat); document.removeEventListener('visibilitychange', vis); if (ch) sb.removeChannel(ch); ch = null; };
    },
  };
}
