// Puts restored photos, voice notes and doodles back into the project's private buckets (after restore.mjs).
// Files that are already there are skipped, so it is safe to run again.
//
// With SUPABASE_SECRET_KEY (Project Settings → API keys; never commit it) it restores everyone's files.
// With CHAT_BACKUP_LINK instead it can only put back the files of the person that link belongs to.
//
//   SUPABASE_URL, SUPABASE_KEY, and SUPABASE_SECRET_KEY or CHAT_BACKUP_LINK   node upload-media.mjs <output folder of restore.mjs>
import fs from 'node:fs'; import path from 'node:path';
import { need, client, secretOf } from './lib.mjs';

const dir = process.argv[2]; if (!dir) { console.error('usage: node upload-media.mjs <restored folder>'); process.exit(2); }
const snap = JSON.parse(fs.readFileSync(path.join(dir, 'chat.json'), 'utf8'));
const url = need('SUPABASE_URL').replace(/\/$/, '');
const secret = process.env.SUPABASE_SECRET_KEY;
const sb = client(url, secret || need('SUPABASE_KEY'));
let device = null;
const mimes = new Map(snap.data.message_attachments.map(a => [a.bucket + '/' + a.storage_path, a.mime]));
try {
  if (!secret) { await sb.signInAnonymously(); const me = await sb.rpc('pair_device', { p_token: secretOf(need('CHAT_BACKUP_LINK')), p_device: 'restore-' + Date.now(), p_label: 'Restore' }); device = me.device_id; }
  let put = 0, skip = 0, fail = [];
  for (const key of Object.keys(snap.media)) {
    const [bucket, ...rest] = key.split('/'); const p = rest.join('/');
    const file = path.join(dir, 'media', key); if (!fs.existsSync(file)) { fail.push(key + ': not in the restored folder'); continue; }
    if (await sb.exists(bucket, p)) { skip++; continue; }
    const mime = mimes.get(key) || ({ '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(p)] || 'application/octet-stream');
    try { await sb.upload(bucket, p, fs.readFileSync(file), mime); put++; } catch (e) { fail.push(key + ': ' + e.message.slice(0, 120)); }
  }
  console.log(`uploaded ${put}, already there ${skip}` + (fail.length ? `, failed ${fail.length}:\n  ` + fail.join('\n  ') : ''));
  if (fail.length) process.exitCode = 1;
} finally {
  if (device) await sb.rpc('revoke_device', { p_device: device }).catch(() => {});
}
