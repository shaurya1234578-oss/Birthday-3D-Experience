# Our Little Universe — the private chat

A two-person chat for Sakshi and Shaurya, opened from the small moon in the top-right corner of the birthday site
(it appears after the secret code). The birthday page loads only a small script for the moon; the chat, its styles,
the emoji data and the database client load when the moon is tapped.

**Live setup (done):** Supabase project `our-little-universe` (ref `itptbosutqlyhdkksrht`, Mumbai, free plan).
The site is built with the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (the publishable
key, public by design). Without them the chat runs in *preview* mode: stored in one browser only.

## How a phone knows who it belongs to (no login, no email, no password)

* Every browser signs itself in invisibly (Supabase anonymous sign-in). That alone gives access to **nothing**.
* A device becomes Sakshi's or Shaurya's once, by opening that person's **personal link**
  (`…/Birthday-3D-Experience/#pair=<secret>`). The secret is 256 random bits; the database keeps only its SHA-256.
  It sits after `#`, so it is never sent to any server, and the page removes it from the address bar at once.
* After that the device opens the chat straight away, every time. Tapping a name on the profile screen is only a
  choice on screen: a device that is not linked to that person is asked for their link and sees nothing.
* Every rule lives in the database (row-level security): a device can read the chat only if it is linked to one of
  the two members, can post only as the person it is linked to, and can change or unsend only that person's messages.
* **Another device:** in the chat, *ⓘ → Devices → Link another device* makes a one-time link (30 minutes, single use).
  Or open the personal link on the new device. *Devices* also shows every linked device, with *Remove*.
* **Lost phone:** remove it from *Devices* on another device. Lost every device: open the personal link again.
* **A link leaked:** run `npm run chat:links`, run the SQL it prints in the Supabase SQL Editor (it cancels the old
  links), and open the new links once on each phone. The links are written to `_private/pairing-links.txt`, which is
  never committed. Keep the links somewhere safe (a password manager or a private note).
* iPhone Safari may clear a site's stored data if the site is not opened for about 7 days. If that happens, the phone
  asks for the link again: open the personal link once more and everything is there.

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

* A private repository, **shaurya1234578-oss/our-little-universe-backup**, runs a backup every night (02:47 India
  time): every table and every file, encrypted (AES-256-GCM with your passphrase), kept for good — nothing is ever
  deleted there. Each run also opens the backup again and checks every file. It also keeps the project awake.
* The scripts are also in `tools/chat-backup/` here. Restore steps: see the backup repository's README.
* **It starts once you add its two secrets** (`CHAT_BACKUP_LINK`, `CHAT_BACKUP_PASSPHRASE`; see that README).
  Keep the passphrase outside GitHub too: without it the backups cannot be opened.
* On a paid Supabase plan, daily backups (and point-in-time recovery as an add-on) are also available.

## Testing

`?gallery=full` skips the code screen on `localhost` only. The end-to-end test used two separate browsers (Chrome,
and Safari's engine at iPhone size), a third device and a stranger against the real project, plus direct API attacks.
