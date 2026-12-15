// Backs up the whole chat: every message, reaction, receipt and profile, and every photo, voice note and doodle.
// It signs in with a personal pairing link, so it can read only what a member of the chat can read, and change nothing else.
// Everything it writes is encrypted with CHAT_BACKUP_PASSPHRASE. Files already backed up are skipped; nothing is ever deleted.
//
//   SUPABASE_URL, SUPABASE_KEY (the publishable key), CHAT_BACKUP_LINK, CHAT_BACKUP_PASSPHRASE   node backup.mjs [folder]
import fs from 'node:fs'; import path from 'node:path';
import { need, client, encrypt, sha256, secretOf, TABLES } from './lib.mjs';

const OUT = path.resolve(process.argv[2] || 'backup');
const pass = need('CHAT_BACKUP_PASSPHRASE'); if (pass.length < 12) { console.error('The passphrase must be at least 12 characters.'); process.exit(2); }
const sb = client(need('SUPABASE_URL').replace(/\/$/, ''), need('SUPABASE_KEY'));
const started = new Date();
let device = null;

try {
  await sb.signInAnonymously();
  const me = await sb.rpc('pair_device', { p_token: secretOf(need('CHAT_BACKUP_LINK')), p_device: 'backup-' + started.toISOString().slice(0, 10), p_label: 'Automatic backup' });
  device = me && me.device_id;
  const data = {};
  for (const [t, order] of TABLES) data[t] = await sb.all(t, order);
  if (!data.conversations.length) throw new Error('The backup link could not read the conversation.');

  // media: every file a message points at, and profile pictures
  const files = new Map();
  for (const a of data.message_attachments) files.set(a.bucket + '/' + a.storage_path, a.mime);
  for (const p of data.profiles) if (p.avatar_url) files.set(p.avatar_url, null);
  const media = {}; let fresh = 0, bytes = 0, missing = [];
  for (const [key, mime] of files) {
    const dest = path.join(OUT, 'media', key + '.enc');
    const index = path.join(OUT, 'media', key + '.sha256');
    if (fs.existsSync(dest) && fs.existsSync(index)) { media[key] = fs.readFileSync(index, 'utf8').trim(); continue; }
    const [bucket, ...rest] = key.split('/');
    let buf; try { buf = await sb.download(bucket, rest.join('/')); } catch (e) { missing.push(key + ' (' + e.message.slice(0, 80) + ')'); continue; }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, encrypt(buf, pass)); fs.writeFileSync(index, sha256(buf) + '\n');
    media[key] = sha256(buf); fresh++; bytes += buf.length;
  }

  const snapshot = { format: 1, takenAt: started.toISOString(), project: process.env.SUPABASE_URL, counts: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.length])), media, missing, data };
  const stamp = started.toISOString().replace(/[:.]/g, '-');
  fs.mkdirSync(path.join(OUT, 'db'), { recursive: true });
  const enc = encrypt(Buffer.from(JSON.stringify(snapshot)), pass);
  fs.writeFileSync(path.join(OUT, 'db', stamp + '.json.enc'), enc);
  fs.writeFileSync(path.join(OUT, 'db', 'latest.json.enc'), enc);
  const line = `${started.toISOString()}  messages ${data.messages.length}  reactions ${data.message_reactions.length}  files ${Object.keys(media).length} (${fresh} new, ${(bytes / 1048576).toFixed(1)} MB)${missing.length ? '  MISSING ' + missing.length : ''}`;
  fs.appendFileSync(path.join(OUT, 'LOG.txt'), line + '\n');
  console.log(line);
  if (missing.length) { console.error('Files that could not be downloaded:\n  ' + missing.join('\n  ')); process.exitCode = 1; }
} finally {
  if (device) await sb.rpc('revoke_device', { p_device: device }).catch(e => console.error('could not remove the backup device:', e.message));
}
