-- The private code in front of the chat, part 1: where the code is checked. Adds things only; nothing is locked until part 2
-- (20261217010000_dm_pin_enforce.sql), so the site can be updated in between without anyone being shut out.
--
--   * The code itself is never stored, here or in the site: dm_pins holds a salted bcrypt hash, set by hand in the SQL editor
--     (docs/CHAT_SETUP.md). The hash is not in this repository, which is public, and no browser can read the table.
--   * dm_unlock() is the only way to try a code. The right one opens a session for that one device (its invisible anonymous
--     user); dm_keepalive() keeps it open while the chat is on screen, dm_lock() ends it.
--   * Wrong tries are counted per device, per internet address and in total, with waits that grow.
-- Safe to run more than once.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.dm_pins (
  id         int generated always as identity primary key,
  pin_hash   text not null check (pin_hash ~ '^\$2[abxy]\$(0[8-9]|1[0-4])\$.{53}$'),
  expires_at timestamptz,                                  -- null: the real code; a time: a code that stops working by itself
  created_at timestamptz not null default now()
);

create table if not exists public.dm_sessions (
  user_id           uuid primary key references auth.users (id) on delete cascade,
  started_at        timestamptz not null default now(),
  expires_at        timestamptz not null,
  first_unlocked_at timestamptz not null default now()
);

create table if not exists public.dm_attempts (
  id      bigint generated always as identity primary key,
  user_id uuid not null,
  ip_hash text,
  ok      boolean not null,
  at      timestamptz not null default now()
);
create index if not exists dm_attempts_user on public.dm_attempts (user_id, at desc);
create index if not exists dm_attempts_time on public.dm_attempts (at desc) where not ok;

alter table public.dm_pins     enable row level security;   -- no policies on these three: no browser ever reads or writes them
alter table public.dm_sessions enable row level security;
alter table public.dm_attempts enable row level security;
revoke all on public.dm_pins, public.dm_sessions, public.dm_attempts from public, anon, authenticated;

-- is this device's session open right now?
create or replace function public.dm_unlocked()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.dm_sessions s where s.user_id = auth.uid() and s.expires_at > now());
$$;

-- try a code. Always answers (never raises for a wrong code), because an error would also undo the record of the try.
--   {"ok": true, "left": seconds}   or   {"ok": false, "wait": seconds until the next try is allowed (0: now)}
create or replace function public.dm_unlock(p_pin text)
returns jsonb language plpgsql volatile security definer set search_path = public as $$
declare
  uid uuid := auth.uid(); hdr jsonb; ip text; known boolean; n int; last_bad timestamptz; until_at timestamptz; ip_until timestamptz; good boolean; wait_s int;
  steps constant int[] := array[60, 120, 300, 900, 3600];      -- after the 5th, 6th, 7th, 8th, 9th+ wrong try in a row
begin
  if uid is null then raise exception 'no session' using errcode = '42501'; end if;
  if p_pin is null or p_pin !~ '^[0-9]{6}$' then return jsonb_build_object('ok', false, 'wait', 0); end if;
  perform pg_advisory_xact_lock(hashtext('dm_unlock'));        -- one try at a time, so many at once cannot slip past the counts
  delete from public.dm_attempts where at < now() - interval '7 days';

  begin hdr := nullif(current_setting('request.headers', true), '')::jsonb; exception when others then hdr := null; end;
  ip := coalesce(hdr ->> 'cf-connecting-ip', btrim(split_part(hdr ->> 'x-forwarded-for', ',', 1)));
  ip := case when coalesce(ip, '') = '' then null else encode(sha256(convert_to('olu:' || ip, 'UTF8')), 'hex') end;

  -- this device: wrong tries in a row
  select count(*), max(a.at) into n, last_bad from public.dm_attempts a
   where a.user_id = uid and not a.ok and a.at > now() - interval '24 hours'
     and a.at > coalesce((select max(b.at) from public.dm_attempts b where b.user_id = uid and b.ok), '-infinity');
  if n >= 5 then until_at := last_bad + make_interval(secs => steps[least(n - 4, 5)]); end if;

  -- everyone else: a device that has opened the chat before is not held up by somebody else's guessing
  known := exists (select 1 from public.dm_sessions where user_id = uid);
  if not known then
    if ip is not null then
      select case when count(*) >= 20 then min(x.at) + interval '1 hour' end into ip_until
        from (select a.at from public.dm_attempts a where a.ip_hash = ip and not a.ok and a.at > now() - interval '1 hour' order by a.at desc limit 20) x;
      until_at := greatest(until_at, ip_until);
    end if;
    if (select count(*) from public.dm_attempts where not ok and at > now() - interval '1 hour') >= 60 then
      until_at := greatest(until_at, now() + interval '10 minutes');
    end if;
  end if;
  if until_at > now() then
    return jsonb_build_object('ok', false, 'wait', ceil(extract(epoch from until_at - now()))::int);
  end if;

  select coalesce(bool_or(p.pin_hash = extensions.crypt(p_pin, p.pin_hash)), false) into good
    from public.dm_pins p where p.expires_at is null or p.expires_at > now();
  insert into public.dm_attempts (user_id, ip_hash, ok) values (uid, ip, good);
  if not good then
    wait_s := case when n + 1 >= 5 then steps[least(n - 3, 5)] else 0 end;
    return jsonb_build_object('ok', false, 'wait', wait_s);
  end if;
  insert into public.dm_sessions (user_id, expires_at) values (uid, now() + interval '15 minutes')
  on conflict (user_id) do update set started_at = now(), expires_at = excluded.expires_at;
  return jsonb_build_object('ok', true, 'left', 900);
end $$;

-- called each minute while the chat is on screen: 15 more minutes, never past 12 hours after the code. Answers the seconds left.
create or replace function public.dm_keepalive()
returns int language plpgsql volatile security definer set search_path = public as $$
declare e timestamptz;
begin
  update public.dm_sessions set expires_at = greatest(expires_at, least(now() + interval '15 minutes', started_at + interval '12 hours'))
   where user_id = auth.uid() and expires_at > now() returning expires_at into e;
  return coalesce(ceil(extract(epoch from e - now()))::int, 0);
end $$;

create or replace function public.dm_lock()
returns void language sql volatile security definer set search_path = public as $$
  update public.dm_sessions set expires_at = now() where user_id = auth.uid() and expires_at > now();
$$;

-- the red number on the moon after the chat is closed: how many, and nothing else
create or replace function public.dm_unread()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.device_sessions d
    join public.conversation_members cm on cm.profile_id = d.profile_id
    join public.messages m on m.conversation_id = cm.conversation_id and m.sender_id <> d.profile_id and m.deleted_at is null
    left join public.read_receipts r on r.conversation_id = cm.conversation_id and r.user_id = d.profile_id
   where d.user_id = auth.uid() and d.revoked_at is null and (r.read_at is null or m.created_at > r.read_at);
$$;

revoke execute on function public.dm_unlocked(), public.dm_unlock(text), public.dm_keepalive(), public.dm_lock(), public.dm_unread() from public, anon;
grant execute on function public.dm_unlocked(), public.dm_unlock(text), public.dm_keepalive(), public.dm_lock(), public.dm_unread() to authenticated;

-- a key only for the daily backup on Shaurya's Mac, which cannot type a code (its secret is made and kept there, never here)
alter table public.pairing_tokens drop constraint if exists pairing_tokens_purpose_check;
alter table public.pairing_tokens add constraint pairing_tokens_purpose_check check (purpose in ('recovery', 'device-link', 'backup'));
