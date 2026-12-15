# Our Little Universe — the private chat

A two-person chat for Sakshi and Shaurya, opened from the small moon in the top-right corner of the birthday site
(it appears after the secret code). The birthday page loads only a small script for the moon; the chat, its styles,
the emoji data and the database client load when the moon is tapped.

**Live setup (done):** Supabase project `our-little-universe` (ref `itptbosutqlyhdkksrht`, Mumbai, free plan).
The site is built with the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable
key, public by design). Without them the chat runs in *preview* mode: stored in one browser only.

## Opening the chat: tap your name (no login, no link, no password)

Open the site → enter the birthday code → tap the moon → tap **Sakshi** or **Shaurya** → chat.

* The device remembers the choice: next time the moon opens straight into the chat. *ⓘ → Switch profile* changes it.
* Behind it, every browser signs itself in invisibly (Supabase anonymous sign-in), and tapping a name links that
  browser to that person (`claim_profile`, migration `20261215010000_tap_to_enter.sql`). The database then stamps
  every message with that person: a changed request cannot post as the other person, edit or unsend their messages,
  and a browser that has not chosen a name sees nothing.
* **The limitation, plainly:** choosing a name is not proof of who you are. Anyone who gets past the birthday code
  on the site can tap either name and read or write the chat as that person. The birthday code is checked inside
  the page, so it is not real security either. If that ever matters, the personal links (below) are the safer way,
  and `claim_profile` can simply be removed to go back to links only.
* Personal links still work (`…/#pair=<secret>`, made by `npm run chat:links`, kept in `_private/`), and
  *ⓘ → Devices* lists every device that has opened the chat.
* iPhone Safari may clear a site's stored data if the site is not opened for about 7 days; then the moon shows the
  two names again: tap yours and everything is there.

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
* **Restore:** `node restore.mjs "<backups>/data" restored` (with `CHAT_BACKUP_PASSPHRASE` set) gives a readable
  `chat.json`, every file as normal files, and `restore.sql`; `upload-media.mjs` puts files back. Steps are in the
  README of the private repository below.
* **Optional, off for now:** the private repository **shaurya1234578-oss/our-little-universe-backup** can run the
  same backup every night on GitHub instead (so it does not depend on the Mac). It needs two repository secrets,
  `CHAT_BACKUP_LINK` and `CHAT_BACKUP_PASSPHRASE`, and then *Actions → Chat backup → Enable workflow*.
* On a paid Supabase plan, daily backups (and point-in-time recovery as an add-on) are also available.

## Testing

`?gallery=full` skips the code screen on `localhost` only. The end-to-end test used two separate browsers (Chrome,
and Safari's engine at iPhone size), a third device and a stranger against the real project, plus direct API attacks.
