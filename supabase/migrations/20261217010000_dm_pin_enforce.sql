-- The private code in front of the chat, part 2: the lock itself. Needs part 1, a row in dm_pins, and the site version that asks for the code.
--
-- Every rule of the chat (tables, files, live updates, and each function that writes) asks current_profile() who this device is.
-- From here on it answers only while the device's code session is open, so without the code the database gives out nothing at
-- all: not through the site, not through a changed copy of it, and not through direct requests. Safe to run more than once.

create or replace function public.current_profile()
returns uuid language sql stable security definer set search_path = public as $$
  select d.profile_id from public.device_sessions d join public.dm_sessions s on s.user_id = d.user_id
   where d.user_id = auth.uid() and d.revoked_at is null and s.expires_at > now();
$$;

create or replace function public.whoami()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'handle', p.handle, 'display_name', p.display_name, 'avatar_url', p.avatar_url,
                            'last_seen_at', p.last_seen_at, 'device_id', d.id)
  from public.device_sessions d join public.profiles p on p.id = d.profile_id
  where d.user_id = auth.uid() and d.revoked_at is null and public.dm_unlocked();
$$;

create or replace function public.claim_profile(p_handle text, p_device text, p_label text default null, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid;
begin
  if uid is null then raise exception 'no session' using errcode = '42501'; end if;
  -- a page opened before the code existed shows this sentence as it is
  if not public.dm_unlocked() then raise exception 'Please close this page and open the website again.' using errcode = '42501'; end if;
  select id into pid from public.profiles where handle = p_handle;
  if pid is null then raise exception 'unknown profile' using errcode = '22023'; end if;
  -- a brake on floods of new devices (switching on a device that is already in is never limited)
  if not exists (select 1 from public.device_sessions where user_id = uid)
     and (select count(*) from public.device_sessions where created_at > now() - interval '1 hour') >= 40 then
    raise exception 'too many new devices in the last hour, try again later';
  end if;
  insert into public.device_sessions (profile_id, user_id, device_identifier, label, user_agent)
    values (pid, uid, left(coalesce(nullif(p_device, ''), uid::text), 80), left(p_label, 80), left(p_user_agent, 400))
  on conflict (user_id) do update set profile_id = excluded.profile_id, revoked_at = null, last_active_at = now(),
    device_identifier = excluded.device_identifier, label = excluded.label, user_agent = excluded.user_agent;
  return public.whoami();
end $$;

-- a personal link needs the code too. Only the Mac's backup key opens a session by itself (15 minutes, not extended).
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
  if t.purpose = 'backup' then
    insert into public.dm_sessions (user_id, expires_at) values (uid, now() + interval '15 minutes')
    on conflict (user_id) do update set started_at = now(), expires_at = excluded.expires_at;
  elsif not public.dm_unlocked() then raise exception 'Please close this page and open the website again.' using errcode = '42501';
  end if;
  insert into public.device_sessions (profile_id, user_id, device_identifier, label, user_agent)
    values (t.profile_id, uid, left(coalesce(p_device, uid::text), 80), left(p_label, 80), left(p_user_agent, 400))
  on conflict (user_id) do update set profile_id = excluded.profile_id, revoked_at = null, last_active_at = now(),
    device_identifier = excluded.device_identifier, label = excluded.label, user_agent = excluded.user_agent;
  update public.pairing_tokens set uses = uses + 1, last_used_at = now() where id = t.id;
  return public.whoami();
end $$;
