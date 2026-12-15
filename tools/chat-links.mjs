#!/usr/bin/env node
/* Makes a new permanent recovery link for Sakshi and for Shaurya (Our Little Universe).
   The secrets go only into _private/pairing-links.txt on this computer (never into git). It prints the SQL to run once in
   Supabase › SQL Editor: it stores only the SHA-256 of each secret, and retires the previous recovery links (devices that
   are already linked stay linked).   Usage: npm run chat:links   (or: node tools/chat-links.mjs https://your.site/path/) */
import { randomBytes, createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const SITE = (process.argv[2] || 'https://shaurya1234578-oss.github.io/Birthday-3D-Experience/').replace(/#.*$/, '');
const people = [['sakshi', 'Sakshi'], ['shaurya', 'Shaurya']];
const out = [], sql = ['-- Our Little Universe: new recovery links (made ' + new Date().toISOString() + ')', 'begin;'];
for (const [handle, name] of people) {
  const secret = randomBytes(32).toString('base64url');                       // 256 bits
  const hash = createHash('sha256').update(secret, 'utf8').digest('hex');
  out.push(`${name}'s personal link (opens the chat on any phone or computer, and links it to ${name}):\n${SITE}#pair=${secret}\n`);
  sql.push(`update public.pairing_tokens set revoked_at = now() where purpose = 'recovery' and revoked_at is null and profile_id = (select id from public.profiles where handle = '${handle}');`);
  sql.push(`insert into public.pairing_tokens (profile_id, token_hash, purpose) select id, decode('${hash}', 'hex'), 'recovery' from public.profiles where handle = '${handle}';`);
}
sql.push('commit;');
mkdirSync('_private', { recursive: true });
writeFileSync('_private/pairing-links.txt', `Our Little Universe: personal links. Keep this private: anyone with a link can open the whole chat as that person. If one leaks, run npm run chat:links again to replace both.\nMade ${new Date().toString()}\n\n` + out.join('\n'), { mode: 0o600 });
writeFileSync('_private/pairing-links.sql', sql.join('\n') + '\n', { mode: 0o600 });
console.log('Saved the links to _private/pairing-links.txt (private, not in git).');
console.log('Run this once in Supabase › SQL Editor (it holds only hashes):\n');
console.log(sql.join('\n'));
