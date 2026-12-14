/* Supabase backend: Postgres for messages, Realtime for live updates, typing and presence, Storage for photos, doodles and voice.
   Only the project URL and its public anon key reach the browser (they are meant to); every row and file is protected by the
   row-level security policies in supabase/migrations. Sign-in is a 6-digit code sent by email to an invited address. */
import { createClient } from '@supabase/supabase-js';
import { uid } from '../util.js';

const BUCKET = 'chat-media';
const SEL = '*, attachments:message_attachments(*), reactions:message_reactions(user_id, emoji, created_at)';

const att = a => ({ id: a.id, kind: a.kind, path: a.storage_path, mime: a.mime, size: a.size_bytes, width: a.width, height: a.height,
  durationMs: a.duration_ms, waveform: a.waveform, position: a.position });
export const toMsg = r => ({
  id: r.id, clientId: r.client_id, convId: r.conversation_id, senderId: r.sender_id, kind: r.kind, body: r.body, replyTo: r.reply_to,
  meta: r.meta || {}, createdAt: r.created_at, editedAt: r.edited_at, deletedAt: r.deleted_at, pinnedAt: r.pinned_at, pinnedBy: r.pinned_by,
  attachments: (r.attachments || []).map(att).sort((a, b) => a.position - b.position),
  reactions: (r.reactions || []).map(x => ({ userId: x.user_id, emoji: x.emoji, createdAt: x.created_at })),
});
const toProfile = p => ({ id: p.id, handle: p.handle, name: p.display_name, avatarPath: p.avatar_path, lastSeenAt: p.last_seen_at });
const ext = m => (/jpeg/.test(m) ? 'jpg' : /png/.test(m) ? 'png' : /webp/.test(m) ? 'webp' : /mp4|m4a|aac/.test(m) ? 'm4a' : /webm/.test(m) ? 'webm' : /ogg/.test(m) ? 'ogg' : 'bin');

export function createSupabaseBackend({ url, anonKey }) {
  const sb = createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'moonchat-auth' },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  let me = null, user = null, ch = null;
  const signed = new Map();                /* storage path -> { url, until } */
  const fail = (r, what) => { if (r.error) { const e = new Error(r.error.message || what); e.cause = r.error; throw e; } return r.data; };

  async function signedUrl(path) {
    const c = signed.get(path); if (c && c.until > Date.now() + 60e3) return c.url;
    const r = await sb.storage.from(BUCKET).createSignedUrl(path, 6 * 3600);
    const u = fail(r, 'Could not open the file').signedUrl; signed.set(path, { url: u, until: Date.now() + 6 * 3600e3 }); return u;
  }

  return {
    mode: 'supabase',
    needsAuth: true,
    async init() {
      const { data } = await sb.auth.getSession();
      user = data.session ? data.session.user : null;
      sb.auth.onAuthStateChange((_e, s) => { user = s ? s.user : null; });
      if (/[?&](code|error_description)=/.test(location.search)) {      /* back from an emailed sign-in link: tidy the address bar */
        const u = new URL(location.href); ['code', 'error', 'error_code', 'error_description'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u);
      }
      return true;
    },
    get signedIn() { return !!user; },
    get email() { return user ? user.email : null; },
    async sendCode(email) {
      fail(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname + '?chat' } }), 'Could not send the code');
    },
    async verifyCode(email, token) {
      const r = fail(await sb.auth.verifyOtp({ email, token, type: 'email' }), 'That code did not work');
      user = r.user;
    },
    /* which profile this signed-in account is (the database decides, from the invitation list; the card she tapped does not) */
    async whoami() {
      if (!user) return null;
      const r = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
      const p = fail(r, 'Could not read your profile');
      return p ? toProfile(p) : null;
    },
    async identify() { me = await this.whoami(); return me; },
    get me() { return me; },
    async profiles() { return fail(await sb.from('profiles').select('*'), 'Could not load profiles').map(toProfile); },
    async conversation() {
      const r = fail(await sb.from('conversations').select('id, title, settings, conversation_members(user_id)').order('created_at').limit(1), 'Could not open the conversation');
      if (!r.length) throw new Error('No conversation yet: run the setup SQL and invite both email addresses.');
      const c = r[0]; return { id: c.id, title: c.title, settings: c.settings || {}, memberIds: (c.conversation_members || []).map(m => m.user_id) };
    },
    async messages(convId, { before = null, limit = 50 } = {}) {
      let q = sb.from('messages').select(SEL).eq('conversation_id', convId).order('created_at', { ascending: false }).limit(limit);
      if (before) q = q.lt('created_at', before);
      return fail(await q, 'Could not load messages').map(toMsg).reverse();
    },
    async message(id) { const r = fail(await sb.from('messages').select(SEL).eq('id', id).maybeSingle(), 'Could not load the message'); return r ? toMsg(r) : null; },
    async send(convId, d, onProgress) {
      const files = d.files || [], atts = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i], path = `${convId}/${me.id}/${d.clientId}/${i}.${ext(f.mime || f.blob.type)}`;
        fail(await sb.storage.from(BUCKET).upload(path, f.blob, { contentType: f.mime || f.blob.type, upsert: true, cacheControl: '31536000' }), 'Upload failed');
        atts.push({ kind: f.kind, storage_path: path, mime: f.mime || f.blob.type, size_bytes: f.blob.size, width: f.width || null, height: f.height || null,
          duration_ms: f.durationMs ? Math.round(f.durationMs) : null, waveform: f.waveform || null, position: i });
        onProgress && onProgress((i + 1) / files.length);
      }
      const id = fail(await sb.rpc('send_message', { p_conversation: convId, p_client_id: d.clientId, p_kind: d.kind, p_body: d.body || null,
        p_reply_to: d.replyTo || null, p_meta: d.meta || {}, p_attachments: atts }), 'Message not sent');
      return this.message(id);
    },
    async edit(id, body) { fail(await sb.from('messages').update({ body }).eq('id', id), 'Could not edit'); return this.message(id); },
    async unsend(id) {
      const m = await this.message(id);
      if (m && m.attachments.length) await sb.storage.from(BUCKET).remove(m.attachments.map(a => a.path));
      fail(await sb.rpc('unsend_message', { p_message: id }), 'Could not unsend'); return this.message(id);
    },
    async react(id, emoji) {
      fail(await sb.rpc('set_reaction', { p_message: id, p_emoji: emoji || null }), 'Reaction failed');
      return this.message(id);
    },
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
      return fail(await sb.from('messages').select(SEL).eq('conversation_id', convId).is('deleted_at', null).ilike('body', `%${s}%`)
        .order('created_at', { ascending: false }).limit(60), 'Search failed').map(toMsg);
    },
    async media(convId) {
      return fail(await sb.from('messages').select(SEL).eq('conversation_id', convId).in('kind', ['image', 'doodle']).is('deleted_at', null)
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
        fail(await sb.storage.from(BUCKET).upload(path, patch.avatarBlob, { contentType: 'image/jpeg', upsert: true }), 'Upload failed');
        row.avatar_path = path;
      }
      fail(await sb.from('profiles').update(row).eq('id', me.id), 'Could not save your profile');
      me = await this.whoami(); return me;
    },
    mediaUrl: signedUrl,
    async mediaBlob(path) { return fail(await sb.storage.from(BUCKET).download(path), 'Download failed'); },
    subscribe(convId, h) {
      let alive = true, beat = 0, wasLive = false;
      const touch = () => sb.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', me.id).then(() => {}, () => {});
      const refetch = async id => { try { const m = await this.message(id); if (m && alive) h.message(m); } catch (e) { /* will come with the next change */ } };
      ch = sb.channel('conv:' + convId, { config: { private: true, presence: { key: me.id }, broadcast: { self: false } } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'conversation_id=eq.' + convId }, p => {
          const r = p.new && p.new.id ? p.new : null; if (!r) return;
          /* a new text or sticker arrives whole; anything else (files, an edit, a reaction, a pin, an unsend) is read back whole,
             so its files and reactions come with it (reactions touch their message, see set_reaction) */
          if (p.eventType === 'INSERT' && (r.kind === 'text' || r.kind === 'sticker')) h.message(toMsg({ ...r, attachments: [], reactions: [] }));
          else refetch(r.id);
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
          if (wasLive) h.resync && h.resync();      /* back after a drop: catch up on whatever was missed */
          wasLive = true;
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') h.status('offline');
      });
      const vis = () => { if (ch) ch.track({ at: Date.now(), away: document.hidden }).catch(() => {}); touch(); };
      document.addEventListener('visibilitychange', vis);
      touch(); beat = setInterval(() => { if (!document.hidden) touch(); }, 60e3);
      return () => { alive = false; clearInterval(beat); document.removeEventListener('visibilitychange', vis); touch(); if (ch) sb.removeChannel(ch); ch = null; };
    },
    async signOut() { await sb.auth.signOut(); me = null; user = null; },
  };
}
