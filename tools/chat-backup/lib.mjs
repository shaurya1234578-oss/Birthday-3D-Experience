// Shared pieces of the chat backup: talking to Supabase with plain HTTPS (no packages needed) and encrypting files.
import crypto from 'node:crypto';

export const need = (name) => { const v = process.env[name]; if (!v) { console.error(`Missing ${name}`); process.exit(2); } return v.trim(); };

// ---------- encryption: AES-256-GCM, key from the passphrase with scrypt; every file has its own salt and IV
const MAGIC = Buffer.from('OLU1');
const kdf = (pass, salt) => crypto.scryptSync(pass, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 96 * 1024 * 1024 });
const keys = new Map();                       // one scrypt per salt and run, so a big backup stays quick
export function encrypt(buf, pass) {
  let k = keys.get('enc'); if (!k) { const salt = crypto.randomBytes(16); k = { salt, key: kdf(pass, salt) }; keys.set('enc', k); }
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', k.key, iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, k.salt, iv, c.getAuthTag(), body]);
}
export function decrypt(buf, pass) {
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error('not a backup file');
  const salt = buf.subarray(4, 20), iv = buf.subarray(20, 32), tag = buf.subarray(32, 48);
  const id = salt.toString('hex'); let key = keys.get(id); if (!key) { key = kdf(pass, salt); keys.set(id, key); }
  const d = crypto.createDecipheriv('aes-256-gcm', key, iv); d.setAuthTag(tag);
  return Buffer.concat([d.update(buf.subarray(48)), d.final()]);          // throws if the passphrase is wrong or the file was changed
}
export const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// ---------- Supabase over HTTPS
export function client(url, apikey) {
  let token = null;
  const h = (extra = {}) => ({ apikey, Authorization: 'Bearer ' + (token || apikey), ...extra });
  const call = async (method, path, body, extra) => {
    for (let i = 0; ; i++) {
      const r = await fetch(url + path, { method, headers: h(extra), body });
      if (r.ok) return r;
      const text = await r.text();
      if (i < 3 && (r.status >= 500 || r.status === 429)) { await new Promise(s => setTimeout(s, 1500 * (i + 1))); continue; }
      throw new Error(`${method} ${path.split('?')[0]} → ${r.status} ${text.slice(0, 200)}`);
    }
  };
  return {
    set token(t) { token = t; },
    async signInAnonymously() { const r = await call('POST', '/auth/v1/signup', JSON.stringify({ data: {} }), { 'Content-Type': 'application/json' }); token = (await r.json()).access_token; },
    async rpc(fn, args = {}) { const r = await call('POST', '/rest/v1/rpc/' + fn, JSON.stringify(args), { 'Content-Type': 'application/json' }); const t = await r.text(); return t ? JSON.parse(t) : null; },
    async all(table, order) {                     // every row the session may read, 1000 at a time
      const out = [];
      for (let from = 0; ; from += 1000) {
        const r = await call('GET', `/rest/v1/${table}?select=*&order=${order}`, undefined, { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' });
        const rows = await r.json(); out.push(...rows); if (rows.length < 1000) return out;
      }
    },
    async download(bucket, path) { const r = await call('GET', `/storage/v1/object/authenticated/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`); return Buffer.from(await r.arrayBuffer()); },
    async upload(bucket, path, buf, mime) { await call('POST', `/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, buf, { 'Content-Type': mime || 'application/octet-stream', 'x-upsert': 'false' }); },
    async exists(bucket, path) { const r = await fetch(`${url}/storage/v1/object/authenticated/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, { method: 'HEAD', headers: h() }); return r.ok; },
  };
}

// a personal link (or just its secret) → the secret
export const secretOf = (link) => { const m = String(link).match(/pair=([A-Za-z0-9_-]{32,200})/); return m ? m[1] : String(link).trim(); };

// the tables the backup holds, in the order a restore needs them
export const TABLES = [
  ['profiles', 'id'], ['conversations', 'id'], ['conversation_members', 'conversation_id,profile_id'],
  ['messages', 'created_at,id'], ['message_attachments', 'created_at,id'], ['message_reactions', 'created_at,id'],
  ['read_receipts', 'conversation_id,user_id'], ['message_favorites', 'created_at,message_id'],
];
