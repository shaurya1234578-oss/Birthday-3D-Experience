-- Our Little Universe: the private chat of Sakshi and Shaurya.
-- Creates everything the chat needs in an empty Supabase project. Safe to run again (it only adds what is missing).
--
-- How identity works (no login screen, no email, no password)
--   * Each browser signs in silently as an anonymous Supabase user. On its own that user can read and write nothing.
--   * A device becomes Sakshi's or Shaurya's only by redeeming a pairing link once (pair_device). The link holds a 256-bit
--     secret; the database stores only its SHA-256 hash. The pairing is kept in device_sessions, so every later visit
--     on that device is automatic. Each person has a permanent recovery link (for a new phone) and can make a one-time,
--     30-minute link from a device that is already paired. Devices can be removed (revoked) at any time.
--   * Every policy below asks the database "which profile is this device paired to?" (current_profile()). Tapping a
--     card on the profile screen proves nothing and grants nothing.
--   * Messages are written through send_message() (one transaction, validated, idempotent per client_id), and only after
--     their files are already in storage. Files live in private buckets; the browser gets short-lived signed links.

-- ===================================================================== tables
create table if not exists public.profiles (
  id           uuid primary key default gen_random_uuid(),
  handle       text not null unique check (handle ~ '^[a-z0-9_]{2,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url   text check (char_length(avatar_url) <= 300),          -- a path in the private bucket chat-files
  last_seen_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.device_sessions (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references public.profiles (id) on delete cascade,
  user_id           uuid not null unique references auth.users (id) on delete cascade,   -- the device's anonymous user
  device_identifier text not null check (char_length(device_identifier) between 8 and 80),
  label             text check (char_length(label) <= 80),
  user_agent        text check (char_length(user_agent) <= 400),
  created_at        timestamptz not null default now(),
  last_active_at    timestamptz not null default now(),
  revoked_at        timestamptz
);
create index if not exists device_sessions_profile on public.device_sessions (profile_id);

create table if not exists public.pairing_tokens (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  token_hash  bytea not null unique check (octet_length(token_hash) = 32),   -- sha256 of the secret; the secret is never stored
  purpose     text not null check (purpose in ('recovery', 'device-link')),
  max_uses    int check (max_uses > 0),
  uses        int not null default 0,
  expires_at  timestamptz,
  created_by  uuid references public.device_sessions (id) on delete set null,
  created_at  timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at  timestamptz
);
create index if not exists pairing_tokens_profile on public.pairing_tokens (profile_id);

create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,
  title           text not null default 'Our Little Universe' check (char_length(title) <= 80),
  settings        jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 4096),
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, profile_id)
);
create index if not exists conversation_members_profile on public.conversation_members (profile_id);

create table if not exists public.messages (
  id                  uuid primary key default gen_random_uuid(),
  conversation_id     uuid not null references public.conversations (id) on delete cascade,
  sender_id           uuid not null references public.profiles (id) on delete restrict,
  client_id           uuid not null,                                   -- made by the sending device; a retry reuses it
  message_type        text not null check (message_type in ('text', 'image', 'doodle', 'voice', 'sticker')),
  content             text check (char_length(content) <= 4000),
  attachment_path     text,                                            -- the main file (bucket/path), for quick previews
  reply_to_message_id uuid references public.messages (id) on delete set null,
  meta                jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 2048),
  created_at          timestamptz not null default now(),              -- the server's clock, never the phone's
  updated_at          timestamptz not null default now(),
  edited_at           timestamptz,
  deleted_at          timestamptz,
  delivery_status     text not null default 'sent' check (delivery_status in ('sent', 'delivered', 'seen')),
  pinned_at           timestamptz,
  pinned_by           uuid references public.profiles (id) on delete set null,
  unique (sender_id, client_id)
);
create index if not exists messages_conv_time on public.messages (conversation_id, created_at desc, id desc);
create index if not exists messages_conv_pinned on public.messages (conversation_id, pinned_at desc) where pinned_at is not null;
create index if not exists messages_reply_to on public.messages (reply_to_message_id) where reply_to_message_id is not null;

create table if not exists public.message_attachments (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  message_id      uuid not null references public.messages (id) on delete cascade,
  bucket          text not null check (bucket in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files')),
  storage_path    text not null,
  media_type      text not null check (media_type in ('image', 'doodle', 'voice', 'drawing')),
  variant         text not null default 'display' check (variant in ('display', 'original', 'source')),
  mime            text not null check (mime ~ '^(image|audio|application)/[a-z0-9.+-]+$'),
  file_size       bigint not null check (file_size between 1 and 26214400),
  width           int check (width between 1 and 20000),
  height          int check (height between 1 and 20000),
  duration_ms     int check (duration_ms between 0 and 600000),
  waveform        jsonb check (waveform is null or (jsonb_typeof(waveform) = 'array' and jsonb_array_length(waveform) <= 128)),
  position        smallint not null default 0 check (position between 0 and 9),
  created_at      timestamptz not null default now(),
  unique (bucket, storage_path)
);
create index if not exists message_attachments_msg on public.message_attachments (message_id);

create table if not exists public.message_reactions (
  id              uuid primary key default gen_random_uuid(),
  message_id      uuid not null references public.messages (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  emoji           text not null check (char_length(emoji) between 1 and 16),
  created_at      timestamptz not null default now(),
  unique (message_id, user_id)
);

-- "delivered" and "seen" as two watermarks per person: everything up to this moment has reached / been read by them
create table if not exists public.read_receipts (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  delivered_at    timestamptz,
  read_at         timestamptz,
  updated_at      timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table if not exists public.message_favorites (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, message_id)
);

-- ===================================================================== the two of you, and your conversation
insert into public.profiles (handle, display_name) values ('sakshi', 'Sakshi'), ('shaurya', 'Shaurya') on conflict (handle) do nothing;
insert into public.conversations (slug) values ('us') on conflict (slug) do nothing;
insert into public.conversation_members (conversation_id, profile_id)
  select c.id, p.id from public.conversations c, public.profiles p where c.slug = 'us' and p.handle in ('sakshi', 'shaurya') on conflict do nothing;
insert into public.read_receipts (conversation_id, user_id)
  select c.id, p.id from public.conversations c, public.profiles p where c.slug = 'us' and p.handle in ('sakshi', 'shaurya') on conflict do nothing;

-- ===================================================================== helpers
-- the profile this device is paired to (null for an unpaired or removed device)
create or replace function public.current_profile()
returns uuid language sql stable security definer set search_path = public as $$
  select d.profile_id from public.device_sessions d where d.user_id = auth.uid() and d.revoked_at is null;
$$;

create or replace function public.is_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members m where m.conversation_id = conv and m.profile_id = public.current_profile());
$$;

create or replace function public.try_uuid(t text)
returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end $$;

create or replace function public.shares_conversation(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members a join public.conversation_members b using (conversation_id)
                 where a.profile_id = public.current_profile() and b.profile_id = other);
$$;

-- ===================================================================== devices and pairing
create or replace function public.whoami()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
                            'last_seen_at', p.last_seen_at, 'device_id', d.id)
  from public.device_sessions d join public.profiles p on p.id = d.profile_id
  where d.user_id = auth.uid() and d.revoked_at is null;
$$;

-- redeem a pairing link on this device; the same device may be re-paired, a removed one comes back
create or replace function public.pair_device(p_token text, p_device text, p_label text default null, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare t public.pairing_tokens; uid uuid := auth.uid();
begin
  if uid is null then raise exception 'no session' using errcode = '42501'; end if;
  if p_token is null or char_length(p_token) not between 32 and 200 then raise exception 'pairing link not valid' using errcode = '42501'; end if;
  select * into t from public.pairing_tokens
   where token_hash = sha256(convert_to(p_token, 'UTF8')) and revoked_at is null
     and (expires_at is null or expires_at > now()) and (max_uses is null or uses < max_uses)
   for update;
  if not found then raise exception 'pairing link not valid' using errcode = '42501'; end if;
  insert into public.device_sessions (profile_id, user_id, device_identifier, label, user_agent)
    values (t.profile_id, uid, left(coalesce(p_device, uid::text), 80), left(p_label, 80), left(p_user_agent, 400))
  on conflict (user_id) do update set profile_id = excluded.profile_id, revoked_at = null, last_active_at = now(),
    device_identifier = excluded.device_identifier, label = excluded.label, user_agent = excluded.user_agent;
  update public.pairing_tokens set uses = uses + 1, last_used_at = now() where id = t.id;
  return public.whoami();
end $$;

-- a one-time link (30 minutes) to pair another phone or computer, made from a device that is already paired
create or replace function public.create_device_link()
returns text language plpgsql volatile security definer set search_path = public as $$
declare me uuid := public.current_profile(); dev uuid; tok text;
begin
  if me is null then raise exception 'this device is not paired' using errcode = '42501'; end if;
  if (select count(*) from public.pairing_tokens where profile_id = me and purpose = 'device-link' and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many links, try again later';
  end if;
  select id into dev from public.device_sessions where user_id = auth.uid();
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');      -- 244 random bits
  insert into public.pairing_tokens (profile_id, token_hash, purpose, max_uses, expires_at, created_by)
    values (me, sha256(convert_to(tok, 'UTF8')), 'device-link', 1, now() + interval '30 minutes', dev);
  return tok;
end $$;

create or replace function public.my_devices()
returns table (id uuid, label text, created_at timestamptz, last_active_at timestamptz, this_device boolean)
language sql stable security definer set search_path = public as $$
  select d.id, d.label, d.created_at, d.last_active_at, d.user_id = auth.uid()
  from public.device_sessions d where d.profile_id = public.current_profile() and d.revoked_at is null
  order by d.last_active_at desc;
$$;

create or replace function public.revoke_device(p_device uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.device_sessions set revoked_at = now()
   where id = p_device and profile_id = public.current_profile() and revoked_at is null;
  if not found then raise exception 'not your device' using errcode = '42501'; end if;
end $$;

create or replace function public.touch_device()
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_profile();
begin
  if me is null then return; end if;
  update public.device_sessions set last_active_at = now() where user_id = auth.uid();
  update public.profiles set last_seen_at = now() where id = me;
end $$;

-- ===================================================================== writes
create or replace function public.send_message(
  p_conversation uuid, p_client_id uuid, p_kind text, p_body text default null, p_reply_to uuid default null,
  p_meta jsonb default '{}'::jsonb, p_attachments jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := public.current_profile(); mid uuid; a jsonb; shown int := 0; main text; b text; mt text; v text; mime text;
        body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if me is null or not public.is_member(p_conversation) then raise exception 'not a member' using errcode = '42501'; end if;
  -- the same message sent twice (a retry after a dropped connection) is stored once
  select id into mid from public.messages where sender_id = me and client_id = p_client_id;
  if found then return mid; end if;
  if p_kind not in ('text', 'image', 'doodle', 'voice', 'sticker') then raise exception 'bad kind'; end if;
  if jsonb_typeof(coalesce(p_attachments, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_attachments, '[]'::jsonb)) > 20 then raise exception 'bad attachments'; end if;
  if p_kind = 'text' and body is null then raise exception 'empty message'; end if;
  if p_kind = 'sticker' and coalesce(p_meta ->> 'sticker', '') !~ '^[a-z0-9-]{1,40}$' then raise exception 'bad sticker'; end if;
  if p_reply_to is not null and not exists (select 1 from public.messages where id = p_reply_to and conversation_id = p_conversation) then
    raise exception 'reply target not in this conversation';
  end if;
  -- check every file before anything is written
  for a in select * from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) loop
    b := a ->> 'bucket'; mt := a ->> 'media_type'; v := coalesce(a ->> 'variant', 'display'); mime := a ->> 'mime';
    if p_kind in ('text', 'sticker') then raise exception 'this kind of message has no files'; end if;
    if not ((p_kind = 'image'  and mt = 'image'   and b = 'chat-images'  and v in ('display', 'original') and mime ~ '^image/(jpeg|png|webp|gif|heic|heif)$')
         or (p_kind = 'doodle' and mt = 'doodle'  and b = 'chat-doodles' and v = 'display' and mime ~ '^image/(png|jpeg|webp)$')
         or (p_kind = 'doodle' and mt = 'drawing' and b = 'chat-doodles' and v = 'source'  and mime = 'application/json')
         or (p_kind = 'voice'  and mt = 'voice'   and b = 'chat-voice'   and v = 'display' and mime ~ '^audio/(mp4|aac|webm|ogg|mpeg|x-m4a|wav)$')) then
      raise exception 'file type not allowed here';
    end if;
    -- every file must sit in this conversation's folder, under the sender's own profile, as this very message
    if (a ->> 'storage_path') not like p_conversation::text || '/' || me::text || '/' || p_client_id::text || '/%' then
      raise exception 'attachment path not allowed';
    end if;
    -- and must really be in storage already: a message never points at a file that was not saved
    if not exists (select 1 from storage.objects o where o.bucket_id = b and o.name = a ->> 'storage_path') then
      raise exception 'file not uploaded yet';
    end if;
    if v = 'display' then shown := shown + 1; if main is null then main := b || '/' || (a ->> 'storage_path'); end if; end if;
  end loop;
  if p_kind = 'image' and shown not between 1 and 10 then raise exception 'photos: 1 to 10'; end if;
  if p_kind in ('doodle', 'voice') and shown <> 1 then raise exception 'one file expected'; end if;

  insert into public.messages (conversation_id, sender_id, client_id, message_type, content, attachment_path, reply_to_message_id, meta)
    values (p_conversation, me, p_client_id, p_kind, body, main, p_reply_to, coalesce(p_meta, '{}'::jsonb))
    returning id into mid;
  insert into public.message_attachments (conversation_id, message_id, bucket, storage_path, media_type, variant, mime, file_size, width, height, duration_ms, waveform, position)
  select p_conversation, mid, f.x ->> 'bucket', f.x ->> 'storage_path', f.x ->> 'media_type', coalesce(f.x ->> 'variant', 'display'), f.x ->> 'mime',
         (f.x ->> 'file_size')::bigint, (f.x ->> 'width')::int, (f.x ->> 'height')::int, (f.x ->> 'duration_ms')::int, nullif(f.x -> 'waveform', 'null'::jsonb), coalesce((f.x ->> 'position')::smallint, 0)
  from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) as f(x);
  update public.conversations set last_message_at = now(), updated_at = now() where id = p_conversation;
  return mid;
end $$;

-- direct UPDATEs by a sender may only change the text of their own, still-present text message
create or replace function public.messages_guard()
returns trigger language plpgsql as $$
begin
  if current_user not in ('authenticated', 'anon') then
    -- this file's own functions (unsend, pin, reactions, receipts). A receipt only moves delivery_status, and
    -- keeps updated_at, so the screens can tell it apart from a real change.
    if (to_jsonb(new) - 'delivery_status' - 'updated_at') = (to_jsonb(old) - 'delivery_status' - 'updated_at') then return new; end if;
    new.updated_at := now(); return new;
  end if;
  if new.id <> old.id or new.conversation_id <> old.conversation_id or new.sender_id <> old.sender_id or new.client_id <> old.client_id
     or new.message_type <> old.message_type or new.created_at <> old.created_at or new.reply_to_message_id is distinct from old.reply_to_message_id
     or new.meta <> old.meta or new.attachment_path is distinct from old.attachment_path or new.delivery_status <> old.delivery_status
     or new.deleted_at is distinct from old.deleted_at or new.pinned_at is distinct from old.pinned_at or new.pinned_by is distinct from old.pinned_by then
    raise exception 'this change is not allowed' using errcode = '42501';
  end if;
  if new.content is distinct from old.content then
    if old.message_type <> 'text' or old.deleted_at is not null then raise exception 'only text messages can be edited'; end if;
    new.content := nullif(btrim(coalesce(new.content, '')), '');
    if new.content is null then raise exception 'empty message'; end if;
    new.edited_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before update on public.messages for each row execute function public.messages_guard();

-- unsend: the text and the file records go; the sender's device removes the files from storage first
create or replace function public.unsend_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.messages where id = p_message and sender_id = public.current_profile()) then
    raise exception 'only your own messages can be unsent' using errcode = '42501';
  end if;
  delete from public.message_attachments where message_id = p_message;
  delete from public.message_reactions where message_id = p_message;
  delete from public.message_favorites where message_id = p_message;
  update public.messages set content = null, meta = '{}'::jsonb, attachment_path = null, deleted_at = now(), pinned_at = null, pinned_by = null where id = p_message;
end $$;

create or replace function public.set_pin(p_message uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  select conversation_id into conv from public.messages where id = p_message and deleted_at is null;
  if conv is null or not public.is_member(conv) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.messages set pinned_at = case when p_on then now() end, pinned_by = case when p_on then public.current_profile() end where id = p_message;
end $$;

-- one reaction per person per message; null removes it. The message is touched so both screens hear about it live.
create or replace function public.set_reaction(p_message uuid, p_emoji text)
returns void language plpgsql security definer set search_path = public as $$
declare conv uuid; me uuid := public.current_profile();
begin
  select conversation_id into conv from public.messages where id = p_message and deleted_at is null;
  if conv is null or not public.is_member(conv) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_emoji is null or btrim(p_emoji) = '' then
    delete from public.message_reactions where message_id = p_message and user_id = me;
  else
    insert into public.message_reactions (message_id, user_id, conversation_id, emoji) values (p_message, me, conv, left(p_emoji, 16))
      on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  update public.messages set updated_at = now() where id = p_message;
end $$;

-- receipts: two watermarks per person, and each message's delivery_status follows them
create or replace function public.mark_receipt(p_conversation uuid, p_delivered timestamptz default null, p_read timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare cap timestamptz := now() + interval '1 minute'; me uuid := public.current_profile(); r public.read_receipts;
begin
  if not public.is_member(p_conversation) then raise exception 'not a member' using errcode = '42501'; end if;
  insert into public.read_receipts as rr (conversation_id, user_id, delivered_at, read_at, updated_at)
    values (p_conversation, me, least(greatest(p_delivered, p_read), cap), least(p_read, cap), now())
  on conflict (conversation_id, user_id) do update set
    delivered_at = greatest(rr.delivered_at, least(greatest(excluded.delivered_at, excluded.read_at), cap)),
    read_at      = greatest(rr.read_at, least(excluded.read_at, cap)),
    updated_at   = now()
  returning * into r;
  update public.messages set delivery_status = 'seen'
   where conversation_id = p_conversation and sender_id <> me and delivery_status <> 'seen' and r.read_at is not null and created_at <= r.read_at;
  update public.messages set delivery_status = 'delivered'
   where conversation_id = p_conversation and sender_id <> me and delivery_status = 'sent' and r.delivered_at is not null and created_at <= r.delivered_at;
end $$;

-- ===================================================================== row-level security
alter table public.profiles             enable row level security;
alter table public.device_sessions      enable row level security;   -- no policies: only through the functions above
alter table public.pairing_tokens       enable row level security;   -- no policies: never visible to a browser
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;
alter table public.message_attachments  enable row level security;
alter table public.message_reactions    enable row level security;
alter table public.read_receipts        enable row level security;
alter table public.message_favorites    enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant usage on schema public to authenticated;

grant select on public.profiles, public.conversations, public.conversation_members, public.messages, public.message_attachments,
                public.message_reactions, public.read_receipts, public.message_favorites to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant update (settings, title) on public.conversations to authenticated;
grant update (content) on public.messages to authenticated;
grant insert, delete on public.message_favorites to authenticated;
grant execute on function
  public.current_profile(), public.is_member(uuid), public.try_uuid(text), public.shares_conversation(uuid),
  public.whoami(), public.pair_device(text, text, text, text), public.create_device_link(), public.my_devices(), public.revoke_device(uuid), public.touch_device(),
  public.send_message(uuid, uuid, text, text, uuid, jsonb, jsonb), public.unsend_message(uuid), public.set_pin(uuid, boolean),
  public.set_reaction(uuid, text), public.mark_receipt(uuid, timestamptz, timestamptz)
to authenticated;

drop policy if exists "profiles: self and partner" on public.profiles;
create policy "profiles: self and partner" on public.profiles for select to authenticated
  using (id = public.current_profile() or public.shares_conversation(id));
drop policy if exists "profiles: edit own" on public.profiles;
create policy "profiles: edit own" on public.profiles for update to authenticated
  using (id = public.current_profile()) with check (id = public.current_profile());

drop policy if exists "conversations: members" on public.conversations;
create policy "conversations: members" on public.conversations for select to authenticated using (public.is_member(id));
drop policy if exists "conversations: members edit" on public.conversations;
create policy "conversations: members edit" on public.conversations for update to authenticated using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists "members: members" on public.conversation_members;
create policy "members: members" on public.conversation_members for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "messages: members read" on public.messages;
create policy "messages: members read" on public.messages for select to authenticated using (public.is_member(conversation_id));
drop policy if exists "messages: sender edits" on public.messages;
create policy "messages: sender edits" on public.messages for update to authenticated
  using (sender_id = public.current_profile() and deleted_at is null) with check (sender_id = public.current_profile());

drop policy if exists "attachments: members read" on public.message_attachments;
create policy "attachments: members read" on public.message_attachments for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "reactions: members read" on public.message_reactions;
create policy "reactions: members read" on public.message_reactions for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "receipts: members read" on public.read_receipts;
create policy "receipts: members read" on public.read_receipts for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "favorites: own" on public.message_favorites;
create policy "favorites: own" on public.message_favorites for select to authenticated using (user_id = public.current_profile());
drop policy if exists "favorites: add own" on public.message_favorites;
create policy "favorites: add own" on public.message_favorites for insert to authenticated
  with check (user_id = public.current_profile() and exists (select 1 from public.messages m where m.id = message_id and public.is_member(m.conversation_id)));
drop policy if exists "favorites: remove own" on public.message_favorites;
create policy "favorites: remove own" on public.message_favorites for delete to authenticated using (user_id = public.current_profile());

-- ===================================================================== storage: four private buckets, members only
-- <conversation id>/<sender profile id>/<message client id>/<file>   (avatars: <conversation id>/<profile id>/avatar-*.jpg)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('chat-images',  'chat-images',  false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif']),
  ('chat-voice',   'chat-voice',   false, 10485760, array['audio/mp4', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/x-m4a', 'audio/wav']),
  ('chat-doodles', 'chat-doodles', false,  8388608, array['image/png', 'image/jpeg', 'image/webp', 'application/json']),
  ('chat-files',   'chat-files',   false,  5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat files: members read" on storage.objects;
create policy "chat files: members read" on storage.objects for select to authenticated
  using (bucket_id in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files') and public.is_member(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "chat files: upload own" on storage.objects;
create policy "chat files: upload own" on storage.objects for insert to authenticated
  with check (bucket_id in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files')
              and public.is_member(public.try_uuid((storage.foldername(name))[1])) and (storage.foldername(name))[2] = public.current_profile()::text);
drop policy if exists "chat files: replace own" on storage.objects;
create policy "chat files: replace own" on storage.objects for update to authenticated
  using (bucket_id in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files') and (storage.foldername(name))[2] = public.current_profile()::text
         and public.is_member(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files') and (storage.foldername(name))[2] = public.current_profile()::text);
drop policy if exists "chat files: delete own" on storage.objects;
create policy "chat files: delete own" on storage.objects for delete to authenticated
  using (bucket_id in ('chat-images', 'chat-voice', 'chat-doodles', 'chat-files') and (storage.foldername(name))[2] = public.current_profile()::text
         and public.is_member(public.try_uuid((storage.foldername(name))[1])));

-- ===================================================================== realtime
-- database changes (each device receives only rows its policies let it read)
do $$
declare t text;
begin
  foreach t in array array['messages', 'read_receipts', 'conversations', 'profiles'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- typing and online status: the private channel "conv:<conversation id>", for its members only
drop policy if exists "conv channel: members listen" on realtime.messages;
create policy "conv channel: members listen" on realtime.messages for select to authenticated
  using (realtime.topic() like 'conv:%' and public.is_member(public.try_uuid(substr(realtime.topic(), 6))));
drop policy if exists "conv channel: members send" on realtime.messages;
create policy "conv channel: members send" on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'conv:%' and public.is_member(public.try_uuid(substr(realtime.topic(), 6))));

-- ===================================================================== recovery links
-- Made with `npm run chat:links` on your computer: it prints two INSERTs holding only the SHA-256 of each secret
-- (the secrets themselves stay in _private/pairing-links.txt, never in git or in this database).
