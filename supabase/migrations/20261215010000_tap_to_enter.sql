-- Tap to enter: choosing "Sakshi" or "Shaurya" on the profile screen is enough to open the chat on that device.
-- No link, login or password. The choice is remembered on the device (its invisible anonymous session), and the
-- database still decides who sends every message from that choice: a request can never claim another sender.
-- Limitation, stated plainly: anyone who gets past the birthday code on the site can choose either name.
-- Personal links (pair_device) keep working too. Safe to run more than once.

create or replace function public.claim_profile(p_handle text, p_device text, p_label text default null, p_user_agent text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); pid uuid;
begin
  if uid is null then raise exception 'no session' using errcode = '42501'; end if;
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

revoke execute on function public.claim_profile(text, text, text, text) from public, anon;
grant execute on function public.claim_profile(text, text, text, text) to authenticated;
