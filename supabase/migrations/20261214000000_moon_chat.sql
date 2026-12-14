-- Our Little Universe: the private chat of Sakshi and Shaurya.
-- Run once in a new Supabase project (SQL Editor, or `supabase db push`). Then invite the two email addresses (bottom of this file).
--
-- Security model
--   * Only the email addresses in chat_allowlist can create an account (a trigger on auth.users refuses everyone else).
--   * Every table has row-level security: a person sees and changes only the conversation they are a member of.
--   * Messages are written through send_message() (one transaction, validated); a sender may edit or unsend only their own.
--   * Files live in the private bucket 'chat-media' under <conversation>/<user>/...; only members can read them,
--     only the uploader can write or delete them. The browser gets short-lived signed links, never public URLs.
--   * Typing and online status travel over a private Realtime channel, also limited to members.

-- ===================================================================== tables
create table if not exists public.chat_allowlist (
  email        text primary key check (email = lower(email)),
  handle       text not null unique check (handle ~ '^[a-z0-9_]{2,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 40)
);

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  handle       text not null unique,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_path  text,
  last_seen_at timestamptz,
  created_at   timestamptz not null default now()
);

create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique,
  title           text not null default 'Our Little Universe' check (char_length(title) <= 80),
  settings        jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 4096),
  last_message_at timestamptz,
  created_at      timestamptz not null default now()
);

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists conversation_members_user on public.conversation_members (user_id);

create table if not exists public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid not null references public.profiles (id) on delete cascade,
  client_id       uuid not null,
  kind            text not null check (kind in ('text', 'image', 'doodle', 'voice', 'sticker')),
  body            text check (char_length(body) <= 4000),
  reply_to        uuid references public.messages (id) on delete set null,
  meta            jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object' and pg_column_size(meta) < 2048),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz,
  pinned_at       timestamptz,
  pinned_by       uuid references public.profiles (id) on delete set null,
  unique (sender_id, client_id)
);
create index if not exists messages_conv_time on public.messages (conversation_id, created_at desc);
create index if not exists messages_conv_pinned on public.messages (conversation_id, pinned_at desc) where pinned_at is not null;

create table if not exists public.message_attachments (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  message_id      uuid not null references public.messages (id) on delete cascade,
  kind            text not null check (kind in ('image', 'doodle', 'voice')),
  storage_path    text not null unique,
  mime            text not null check (mime ~ '^(image|audio)/[a-z0-9.+-]+$'),
  size_bytes      bigint not null check (size_bytes between 1 and 26214400),
  width           int check (width between 1 and 10000),
  height          int check (height between 1 and 10000),
  duration_ms     int check (duration_ms between 0 and 600000),
  waveform        jsonb check (waveform is null or (jsonb_typeof(waveform) = 'array' and jsonb_array_length(waveform) <= 128)),
  position        smallint not null default 0 check (position between 0 and 9),
  created_at      timestamptz not null default now()
);
create index if not exists message_attachments_msg on public.message_attachments (message_id);

create table if not exists public.message_reactions (
  message_id      uuid not null references public.messages (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  emoji           text not null check (char_length(emoji) between 1 and 16),
  created_at      timestamptz not null default now(),
  primary key (message_id, user_id)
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

-- ===================================================================== helpers
create or replace function public.is_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members m where m.conversation_id = conv and m.user_id = auth.uid());
$$;

create or replace function public.try_uuid(t text)
returns uuid language plpgsql immutable as $$
begin return t::uuid; exception when others then return null; end $$;

create or replace function public.shares_conversation(other uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members a join public.conversation_members b using (conversation_id)
                 where a.user_id = auth.uid() and b.user_id = other);
$$;

-- ===================================================================== sign-up: invited emails only
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare inv public.chat_allowlist; conv uuid;
begin
  select * into inv from public.chat_allowlist where email = lower(new.email);
  if not found then
    raise exception 'not invited' using errcode = '42501';
  end if;
  insert into public.profiles (id, handle, display_name) values (new.id, inv.handle, inv.display_name)
    on conflict (id) do nothing;
  insert into public.conversations (slug) values ('us') on conflict (slug) do nothing;
  select id into conv from public.conversations where slug = 'us';
  insert into public.conversation_members (conversation_id, user_id) values (conv, new.id) on conflict do nothing;
  insert into public.read_receipts (conversation_id, user_id) values (conv, new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ===================================================================== writes
create or replace function public.send_message(
  p_conversation uuid, p_client_id uuid, p_kind text, p_body text default null, p_reply_to uuid default null,
  p_meta jsonb default '{}'::jsonb, p_attachments jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mid uuid; a jsonb; n int; body text := nullif(btrim(coalesce(p_body, '')), '');
begin
  if me is null or not public.is_member(p_conversation) then raise exception 'not a member' using errcode = '42501'; end if;
  -- the same message sent twice (a retry after a dropped connection) is stored once
  select id into mid from public.messages where sender_id = me and client_id = p_client_id;
  if found then return mid; end if;
  if p_kind not in ('text', 'image', 'doodle', 'voice', 'sticker') then raise exception 'bad kind'; end if;
  n := coalesce(jsonb_array_length(p_attachments), 0);
  if p_kind = 'text' and (body is null or n > 0) then raise exception 'empty message'; end if;
  if p_kind = 'sticker' and (coalesce(p_meta ->> 'sticker', '') !~ '^[a-z0-9-]{1,40}$' or n > 0) then raise exception 'bad sticker'; end if;
  if p_kind = 'image' and n not between 1 and 10 then raise exception 'photos: 1 to 10'; end if;
  if p_kind in ('doodle', 'voice') and n <> 1 then raise exception 'one file expected'; end if;
  if p_reply_to is not null and not exists (select 1 from public.messages where id = p_reply_to and conversation_id = p_conversation) then
    raise exception 'reply target not in this conversation';
  end if;
  insert into public.messages (conversation_id, sender_id, client_id, kind, body, reply_to, meta)
    values (p_conversation, me, p_client_id, p_kind, body, p_reply_to, coalesce(p_meta, '{}'::jsonb))
    returning id into mid;
  for a in select * from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) loop
    -- every file must sit in this conversation's folder, under the sender's own name, as this very message
    if (a ->> 'storage_path') not like p_conversation::text || '/' || me::text || '/' || p_client_id::text || '/%' then
      raise exception 'attachment path not allowed';
    end if;
    insert into public.message_attachments (conversation_id, message_id, kind, storage_path, mime, size_bytes, width, height, duration_ms, waveform, position)
    values (p_conversation, mid, case when p_kind = 'image' then 'image' else p_kind end, a ->> 'storage_path', a ->> 'mime', (a ->> 'size_bytes')::bigint,
            (a ->> 'width')::int, (a ->> 'height')::int, (a ->> 'duration_ms')::int, a -> 'waveform', coalesce((a ->> 'position')::smallint, 0));
  end loop;
  update public.conversations set last_message_at = now() where id = p_conversation;
  return mid;
end $$;

-- direct UPDATEs by a sender may only change the text of their own, still-present text message
create or replace function public.messages_guard()
returns trigger language plpgsql as $$
begin
  -- changes made by this file's own functions (unsend, pin, reactions) run as the owner, not as a signed-in browser
  if current_user not in ('authenticated', 'anon') then new.updated_at := now(); return new; end if;
  if new.id <> old.id or new.conversation_id <> old.conversation_id or new.sender_id <> old.sender_id or new.client_id <> old.client_id
     or new.kind <> old.kind or new.created_at <> old.created_at or new.reply_to is distinct from old.reply_to or new.meta <> old.meta
     or new.deleted_at is distinct from old.deleted_at or new.pinned_at is distinct from old.pinned_at or new.pinned_by is distinct from old.pinned_by then
    raise exception 'this change is not allowed' using errcode = '42501';
  end if;
  if new.body is distinct from old.body then
    if old.kind <> 'text' or old.deleted_at is not null then raise exception 'only text messages can be edited'; end if;
    new.body := nullif(btrim(coalesce(new.body, '')), '');
    if new.body is null then raise exception 'empty message'; end if;
    new.edited_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before update on public.messages for each row execute function public.messages_guard();

create or replace function public.unsend_message(p_message uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.messages where id = p_message and sender_id = auth.uid()) then
    raise exception 'only your own messages can be unsent' using errcode = '42501';
  end if;
  delete from public.message_attachments where message_id = p_message;
  delete from public.message_reactions where message_id = p_message;
  delete from public.message_favorites where message_id = p_message;
  update public.messages set body = null, meta = '{}'::jsonb, deleted_at = now(), pinned_at = null, pinned_by = null where id = p_message;
end $$;

create or replace function public.set_pin(p_message uuid, p_on boolean)
returns void language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  select conversation_id into conv from public.messages where id = p_message and deleted_at is null;
  if conv is null or not public.is_member(conv) then raise exception 'not allowed' using errcode = '42501'; end if;
  update public.messages set pinned_at = case when p_on then now() end, pinned_by = case when p_on then auth.uid() end where id = p_message;
end $$;

-- one reaction per person per message; null removes it. The message is touched so both screens hear about it live.
create or replace function public.set_reaction(p_message uuid, p_emoji text)
returns void language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  select conversation_id into conv from public.messages where id = p_message and deleted_at is null;
  if conv is null or not public.is_member(conv) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_emoji is null or btrim(p_emoji) = '' then
    delete from public.message_reactions where message_id = p_message and user_id = auth.uid();
  else
    insert into public.message_reactions (message_id, user_id, conversation_id, emoji) values (p_message, auth.uid(), conv, p_emoji)
      on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  end if;
  update public.messages set updated_at = now() where id = p_message;
end $$;

create or replace function public.mark_receipt(p_conversation uuid, p_delivered timestamptz default null, p_read timestamptz default null)
returns void language plpgsql security definer set search_path = public as $$
declare cap timestamptz := now() + interval '1 minute';
begin
  if not public.is_member(p_conversation) then raise exception 'not a member' using errcode = '42501'; end if;
  insert into public.read_receipts as r (conversation_id, user_id, delivered_at, read_at, updated_at)
    values (p_conversation, auth.uid(), least(greatest(p_delivered, p_read), cap), least(p_read, cap), now())
  on conflict (conversation_id, user_id) do update set
    delivered_at = greatest(r.delivered_at, least(greatest(excluded.delivered_at, excluded.read_at), cap)),
    read_at      = greatest(r.read_at, least(excluded.read_at, cap)),
    updated_at   = now();
end $$;

-- ===================================================================== row-level security
alter table public.chat_allowlist       enable row level security;   -- no policies: invisible to the browser
alter table public.profiles             enable row level security;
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
grant update (display_name, avatar_path, last_seen_at) on public.profiles to authenticated;
grant update (settings, title) on public.conversations to authenticated;
grant update (body) on public.messages to authenticated;
grant insert, delete on public.message_favorites to authenticated;
grant execute on function public.send_message(uuid, uuid, text, text, uuid, jsonb, jsonb), public.unsend_message(uuid), public.set_pin(uuid, boolean),
  public.set_reaction(uuid, text), public.mark_receipt(uuid, timestamptz, timestamptz), public.is_member(uuid), public.try_uuid(text),
  public.shares_conversation(uuid) to authenticated;

drop policy if exists "profiles: self and partner" on public.profiles;
create policy "profiles: self and partner" on public.profiles for select to authenticated using (id = auth.uid() or public.shares_conversation(id));
drop policy if exists "profiles: edit own" on public.profiles;
create policy "profiles: edit own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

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
  using (sender_id = auth.uid() and deleted_at is null) with check (sender_id = auth.uid());

drop policy if exists "attachments: members read" on public.message_attachments;
create policy "attachments: members read" on public.message_attachments for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "reactions: members read" on public.message_reactions;
create policy "reactions: members read" on public.message_reactions for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "receipts: members read" on public.read_receipts;
create policy "receipts: members read" on public.read_receipts for select to authenticated using (public.is_member(conversation_id));

drop policy if exists "favorites: own" on public.message_favorites;
create policy "favorites: own" on public.message_favorites for select to authenticated using (user_id = auth.uid());
drop policy if exists "favorites: add own" on public.message_favorites;
create policy "favorites: add own" on public.message_favorites for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.messages m where m.id = message_id and public.is_member(m.conversation_id)));
drop policy if exists "favorites: remove own" on public.message_favorites;
create policy "favorites: remove own" on public.message_favorites for delete to authenticated using (user_id = auth.uid());

-- ===================================================================== storage: private bucket, members only
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-media', 'chat-media', false, 26214400, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'audio/mp4', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "chat-media: members read" on storage.objects;
create policy "chat-media: members read" on storage.objects for select to authenticated
  using (bucket_id = 'chat-media' and public.is_member(public.try_uuid((storage.foldername(name))[1])));
drop policy if exists "chat-media: upload own" on storage.objects;
create policy "chat-media: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and public.is_member(public.try_uuid((storage.foldername(name))[1])) and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "chat-media: replace own" on storage.objects;
create policy "chat-media: replace own" on storage.objects for update to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text and public.is_member(public.try_uuid((storage.foldername(name))[1])))
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists "chat-media: delete own" on storage.objects;
create policy "chat-media: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = auth.uid()::text and public.is_member(public.try_uuid((storage.foldername(name))[1])));

-- ===================================================================== realtime
-- database changes (each person receives only rows their policies let them read)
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

-- ===================================================================== invite the two of you (edit the emails, then run)
-- insert into public.chat_allowlist (email, handle, display_name) values
--   ('sakshi@example.com',  'sakshi',  'Sakshi'),
--   ('shaurya@example.com', 'shaurya', 'Shaurya')
-- on conflict (email) do update set handle = excluded.handle, display_name = excluded.display_name;
