# Our Little Universe — the private chat

A two-person chat for Sakshi and Shaurya, opened from the small moon in the top-right corner of the birthday site
(it appears after the secret code). The birthday page loads only a small script for the moon; the chat, its styles,
the emoji data and the database client load when the moon is tapped.

**Live setup (done):** Supabase project `our-little-universe` (ref `itptbosutqlyhdkksrht`, Mumbai, free plan).
The site is built with the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable
key, public by design). Without them the chat runs in *preview* mode: stored in one browser only.

## Opening the chat: the private code

Open the site → enter the birthday code → tap the moon → enter the **private six-digit code** → (the first time on a
device: tap **Sakshi** or **Shaurya**) → chat. The code is asked every time the moon is tapped.

**How the lock works.** The code is not checked in the page. The page sends it to the database (`dm_unlock`), which
compares it with a salted bcrypt hash and opens a session for that one device. Every rule of the chat asks
`current_profile()`, and that answers only while the session is open, so without the code the database gives out no
message, file, live update or name, whatever is done to the page. (Migrations `20261217000000_dm_pin.sql` and
`20261217010000_dm_pin_enforce.sql`; screen in `src/chat/gate.js`.)

* **The session** lasts 15 minutes and is extended while the chat is on screen, at most 12 hours. Closing the chat, a
  refresh, or leaving the page ends it. When it ends, the conversation leaves the page and the code screen returns.
  A message still being sent then waits in the queue on the device and goes out after the code.
* **Wrong tries:** the 5th in a row makes that device wait 1 minute, then 2, 5, 15 and 60. Twenty an hour from one
  internet address, or sixty an hour in total, also make *new* devices wait; a device that opened the chat before is
  not held up by that.
* **The code and its hash are never in this repository** (it is public), in the site, in the console or in the
  browser's storage. The hash is only in the table `dm_pins`, which no browser can read.
* **To change the code**, run this in the Supabase SQL editor with the new six digits, then clear the editor:
  `update public.dm_pins set pin_hash = extensions.crypt('NEW CODE', extensions.gen_salt('bf', 11)) where expires_at is null;`

**Limits, plainly.**

* *No HttpOnly cookie.* GitHub Pages serves files only and the database lives on another domain, so a login cookie
  would be a third-party cookie, which iPhones block. Instead the browser keeps its invisible Supabase session in its
  own storage, and that session opens nothing until the database has accepted the code.
* A six-digit code is only as private as the people who know it. The waits above make guessing it take many months at best.
* Links to photos and voice notes that were already opened keep working for up to one hour.
* After the code, tapping a name is still not proof of who you are: both of you use the same code.

**Devices.** Every browser signs itself in invisibly (Supabase anonymous sign-in); tapping a name links that browser to
that person (`claim_profile`) and is remembered, and the database stamps every message with that person. *ⓘ → Switch
profile* changes it. Personal links (`…/#pair=<secret>`, kept in `_private/`) still work, after the code. iPhone Safari
may clear a site's stored data after about 7 days without a visit; then tap your name again and everything is there.

## What is stored, and where

Postgres tables (migration `supabase/migrations/20261215000000_our_little_universe.sql`):
`profiles`, `device_sessions`, `pairing_tokens`, `conversations`, `conversation_members`, `messages`
(`message_type`, `content`, `attachment_path`, `reply_to_message_id`, `edited_at`, `deleted_at`, `delivery_status`,
`pinned_at`, …), `message_attachments`, `message_reactions`, `read_receipts`, `message_favorites`.

Private storage buckets (no public URLs; the app shows files through signed links that expire):

| Bucket | Holds | Limit |
|---|---|---|
| `chat-images` | photo preview (≤2048 px JPEG) **and** the original file | 25 MB |
| `chat-voice` | voice notes (m4a/webm) | 10 MB |
| `chat-doodles` | doodle picture **and** its drawing data (JSON) | 8 MB |
| `chat-files` | profile pictures | 5 MB |

Paths are `<conversation>/<sender profile>/<message id>/…`; the database checks that the sender may write there, that
the file really was uploaded, and its type, before the message is saved.

**Sending:** a message is shown as *Sending…* (with upload progress) until the database has saved it, then *Sent*,
*Delivered*, *Seen*. Without a connection it stays *Waiting for connection* in a queue kept on the device (IndexedDB),
also across closing the page, and is sent by itself when the connection returns. Every message carries an id made on
the device, so a retry can never save it twice. If saving fails for good, it shows *Not sent* with *Retry* and
*Delete*, and the files already uploaded for it are removed.

## Backups

Supabase's free plan has **no downloadable backups** and pauses a project after a week without use. So:

* **On Shaurya's Mac (running):** every evening at 21:30 macOS runs a backup (launch agent
  `com.ourlittleuniverse.backup`, scripts in `~/Library/Application Support/OurLittleUniverseBackup/`). It copies
  every table and every photo, voice note and doodle into `~/Our Little Universe Backups/data`, encrypted with the
  passphrase in `~/Our Little Universe Backups/PASSPHRASE.txt`, and never deletes anything. If the Mac is asleep at
  21:30, it runs when the Mac wakes. Each run is logged in `backup-log.txt` there. Copy that whole folder to a USB
  drive or cloud drive now and then, so a copy exists off the Mac.
  It cannot type the private code, so it has a key of its own (`CHAT_BACKUP_LINK` in `config.env` there, a pairing token
  with purpose `backup`): the only thing that opens a session without the code. Keep that folder private.
* **Restore:** `node restore.mjs "<backups>/data" restored` (with `CHAT_BACKUP_PASSPHRASE` set) gives a readable
  `chat.json`, every file as normal files, and `restore.sql`; `upload-media.mjs` puts files back. Steps are in the
  README of the private repository below.
* **Optional, off for now:** the private repository **shaurya1234578-oss/our-little-universe-backup** can run the
  same backup every night on GitHub instead (so it does not depend on the Mac). It needs two repository secrets,
  `CHAT_BACKUP_LINK` (the Mac's backup key; a personal link no longer works here) and `CHAT_BACKUP_PASSPHRASE`, and then *Actions → Chat backup → Enable workflow*.
* On a paid Supabase plan, daily backups (and point-in-time recovery as an add-on) are also available.

## Testing

`?gallery=full` skips the *birthday* code screen on `localhost` only; nothing skips the chat's code. The preview without a
database uses a made-up code, `246810`, which opens nothing on the live site. The end-to-end test used two separate browsers (Chrome,
and Safari's engine at iPhone size), a third device and a stranger against the real project, plus direct API attacks.
