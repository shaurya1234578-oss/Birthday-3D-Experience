# Our Little Universe — the private chat

A two-person chat for Sakshi and Shaurya, opened from the small moon in the top-right corner of the birthday site
(it appears only after the secret code). It is lazy-loaded: the birthday page itself loads only an 8.7 KB script for the
moon; the chat (≈84 KB), its styles, the emoji data and the database client are fetched only when the moon is tapped.

## Two modes

| Mode | When | What works |
|---|---|---|
| **Preview on this device** | `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` not set (today) | Everything, but stored in this browser only (IndexedDB) and shared live between tabs of the same browser (BroadcastChannel). A banner says so. Nothing reaches the other person's phone. |
| **Connected** | Both variables set at build time | Real accounts, messages, photos, voice notes and doodles stored in Supabase; live delivery, typing, online, delivered and seen across devices. |

Picking "Enter as Sakshi / Shaurya" is **not** a password. In connected mode the card only says which profile you
want; the first time on a device you prove it with a 6-digit code sent to that person's invited email address, and the
database decides which profile the account is (from the invitation list), not the card that was tapped.

## Connect it (about 15 minutes, done once)

1. **Create a Supabase project** at <https://supabase.com> (the free plan is enough). Note the region nearest to you both.
2. **Create the database.** Open *SQL Editor → New query*, paste all of
   [`supabase/migrations/20261214000000_moon_chat.sql`](../supabase/migrations/20261214000000_moon_chat.sql) and *Run*.
   It is safe to run again. It creates the tables, security policies, the private `chat-media` storage bucket and the
   realtime setup. (It is written for a fresh project: it removes the default browser access to *all* tables in
   `public` and grants back only what the chat needs.)
3. **Invite the two of you.** In a new query (use your real addresses, in lower case):
   ```sql
   insert into public.chat_allowlist (email, handle, display_name) values
     ('her-email@example.com', 'sakshi',  'Sakshi'),
     ('your-email@example.com', 'shaurya', 'Shaurya');
   ```
   Any other email is refused when it tries to sign in.
4. **Email codes.** *Authentication → Emails → Templates*: in both **Magic Link** and **Confirm signup** (the first
   sign-in of each of you uses the second), put the code in the message, for example
   `<p>Your code for Our Little Universe: <b>{{ .Token }}</b></p>` (keep `{{ .ConfirmationURL }}` too if you like —
   the link also works and brings you back to the chat). Check *Authentication → Providers → Email* is on.
   For reliable delivery beyond a few emails an hour, add your own SMTP under *Authentication → Emails → SMTP Settings*.
5. **Allowed address.** *Authentication → URL Configuration*: set *Site URL* to
   `https://shaurya1234578-oss.github.io/Birthday-3D-Experience/` and add the same address (and
   `http://localhost:5173/` for testing) to *Redirect URLs*.
6. **Realtime.** *Realtime → Settings*: turn **off** "Allow public access", so only private channels (which the chat
   uses, limited to the two members by the policies in step 2) are allowed.
7. **Give the site the two public values.** From *Project Settings → API* copy the *Project URL* and the *anon public*
   key (never the `service_role` key). On GitHub: repository *Settings → Secrets and variables → Actions → Variables →
   New repository variable*: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
8. **Deploy.** Push to `main` (or run the *Deploy site to GitHub Pages* workflow by hand). The preview banner disappears
   once the site is built with the two variables.

For local testing, copy `.env.example` to `.env.local`, fill in the same two values and run `npm run dev`.

## How it is protected

* Accounts: only invited emails can be created (trigger on `auth.users`); sessions are Supabase Auth (PKCE).
* Row-level security on every table: a person reads only the conversation they belong to; nobody reads the invitation list.
* Writes go through checked functions: `send_message` (validated, idempotent on retry, files must be in the sender's own
  folder of this message), `unsend_message` and edits (own messages only), `set_reaction`, `set_pin`, `mark_receipt`.
* Files: private bucket, read by members through short-lived signed links; only the uploader can write or delete.
* Typing and online status: a private Realtime channel `conv:<id>`, members only. They are not stored (they are moments,
  not records); "last active" is stored on the profile.
* The policies were tested on PostgreSQL 18 with stand-ins for Supabase's auth/storage/realtime: 43 checks covering the
  two members, an outsider and anonymous visitors (see the final report).

## What is where

| File | Purpose |
|---|---|
| `src/chat/entry.js` | The moon button, its moonlight transition and lazy loading (the only part in the main page) |
| `src/chat/app.js` | Profiles, sign-in, sidebar, conversation, actions, composer, search, details |
| `src/chat/chat.css` | The design (all scoped under `.mc-root`) |
| `src/chat/doodle.js`, `voice.js`, `viewer.js`, `emoji.js`, `stickers.js`, `icons.js`, `util.js` | Feature modules |
| `src/chat/backend/` | `supabase.js` (connected), `local.js` (preview), `index.js` (chooses) |
| `supabase/migrations/…_moon_chat.sql` | Database, security, storage and realtime |
| `index.html` | Three small hooks: announce the unlock, pause the story's scroll while the chat is open, lower the music |

## Not included (needs more than this site)

* Push notifications when the site is closed (needs a service worker and a push service).
* End-to-end encryption (messages are encrypted in transit and at rest by Supabase, but the project owner can read them).
* When a message with photos is unsent, its files are deleted by the sender's browser; if that browser goes offline at
  that moment, a file can remain in storage (still private to the two of you).
