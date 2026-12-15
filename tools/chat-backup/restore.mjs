// Opens a backup: decrypts the newest (or a chosen) snapshot and every media file into a plain folder,
// checks each file against its fingerprint, and writes restore.sql, which puts the chat back into a database.
//
//   CHAT_BACKUP_PASSPHRASE=...  node restore.mjs <backup folder> <output folder> [db/<snapshot>.json.enc]
import fs from 'node:fs'; import path from 'node:path';
import { need, decrypt, sha256, TABLES } from './lib.mjs';

const [src, out, pick] = process.argv.slice(2);
if (!src || !out) { console.error('usage: node restore.mjs <backup folder> <output folder> [db/<snapshot>.json.enc]'); process.exit(2); }
const pass = need('CHAT_BACKUP_PASSPHRASE');
let snap;
try { snap = JSON.parse(decrypt(fs.readFileSync(path.join(src, pick || 'db/latest.json.enc')), pass)); }
catch (e) { console.error(/authenticate/.test(e.message) ? 'Wrong passphrase (or the file was damaged): nothing could be opened.' : e.message); process.exit(1); }
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'chat.json'), JSON.stringify(snap, null, 1));

let ok = 0, bad = [];
for (const [key, want] of Object.entries(snap.media)) {
  const enc = path.join(src, 'media', key + '.enc');
  try {
    const buf = decrypt(fs.readFileSync(enc), pass);
    if (sha256(buf) !== want) throw new Error('fingerprint does not match');
    const dest = path.join(out, 'media', key); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, buf); ok++;
  } catch (e) { bad.push(key + ': ' + e.message); }
}

// restore.sql: run it in the SQL editor of a project that already has the chat's migration.
// On a brand-new project it first swaps the freshly made Sakshi/Shaurya/conversation rows for the backed-up ones (same ids,
// so every message still points at the right person). Rows that already exist are left as they are, so it is safe to run twice.
const tag = '$olu' + Math.random().toString(36).slice(2, 8) + '$';
const json = JSON.stringify(snap.data); if (json.includes(tag)) throw new Error('unlucky tag, run again');
const sql = [
  '-- Restore of the chat backup taken ' + snap.takenAt,
  'begin;',
  `create temp table olu_backup on commit drop as select ${tag}${json}${tag}::jsonb as d;`,
  `delete from public.profiles p using jsonb_to_recordset((select d->'profiles' from olu_backup)) as b(id uuid, handle text)
     where p.handle = b.handle and p.id <> b.id and not exists (select 1 from public.messages m where m.sender_id = p.id);`,
  `delete from public.conversations c using jsonb_to_recordset((select d->'conversations' from olu_backup)) as b(id uuid, slug text)
     where c.slug = b.slug and c.id <> b.id and not exists (select 1 from public.messages m where m.conversation_id = c.id);`,
  ...TABLES.map(([t]) => `insert into public.${t} select * from jsonb_populate_recordset(null::public.${t}, (select d->'${t}' from olu_backup)) on conflict do nothing;`),
  `update public.conversations c set last_message_at = (select max(created_at) from public.messages m where m.conversation_id = c.id);`,
  `select ${TABLES.map(([t]) => `(select count(*) from public.${t}) as ${t}`).join(', ')};`,
  'commit;', '',
].join('\n');
fs.writeFileSync(path.join(out, 'restore.sql'), sql);

console.log(`snapshot ${snap.takenAt}: ${Object.entries(snap.counts).map(([k, v]) => k + ' ' + v).join(', ')}`);
console.log(`media: ${ok} files restored and checked` + (bad.length ? `, ${bad.length} FAILED:\n  ` + bad.join('\n  ') : ''));
if (snap.missing && snap.missing.length) console.log('note: when this backup was taken, these files were already missing:\n  ' + snap.missing.join('\n  '));
if (bad.length) process.exitCode = 1;
