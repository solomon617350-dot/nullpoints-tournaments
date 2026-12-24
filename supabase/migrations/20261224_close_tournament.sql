-- NullPoints: manual tournament completion and cancellation.
-- Apply once to the existing Supabase project using its SQL Editor.
-- Existing tables, registrations, results, access policies and MFA checks are preserved.
begin;

alter table public.np_tournaments
  drop constraint if exists np_tournaments_status_check;
alter table public.np_tournaments
  add constraint np_tournaments_status_check
  check (status in ('open','checkin','live','completed','cancelled'));

create or replace function public.np_close_tournament(p_tid uuid, p_action text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.np_tournaments;
  next_status text;
  audit_action text;
begin
  if not public.np_is_admin() then
    raise exception 'Недостаточно прав — требуется 2FA';
  end if;

  select * into t from public.np_tournaments where id = p_tid for update;
  if not found or t.archive_key is not null then
    raise exception 'Турнир недоступен для изменения';
  end if;

  if p_action = 'finish' and t.status = 'live' then
    next_status := 'completed';
    audit_action := 'finish';
  elsif p_action = 'cancel' and t.status in ('open','checkin','live') then
    next_status := 'cancelled';
    audit_action := 'cancel_tournament';
  else
    raise exception 'Действие недоступно на этом этапе';
  end if;

  -- Keep entries, matches and reports unchanged; existing write RPCs
  -- prohibit joining or reporting a match after the tournament is closed.
  update public.np_tournaments set status = next_status where id = p_tid;
  insert into public.np_audit(actor, action, target)
    values (auth.uid(), audit_action, p_tid);
end;
$$;

revoke all on function public.np_close_tournament(uuid,text) from public, anon, authenticated;
grant execute on function public.np_close_tournament(uuid,text) to authenticated;

notify pgrst, 'reload schema';
commit;
