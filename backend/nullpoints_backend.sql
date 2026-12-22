-- NullPoints 0.7 — NEW isolated Supabase project only; review and test before production.
-- Registration is closed by default. No passwords, service keys or account identifiers here.
begin;
create table public.np_profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 nick text not null check (nick ~ '^[A-Za-z0-9_]{3,16}$'),
 telegram text check (telegram is null or telegram ~ '^@[A-Za-z0-9_]{5,32}$')
);
create unique index np_unique_nick on public.np_profiles(lower(nick));
create table public.np_roles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 role text not null check (role in ('owner','admin'))
);
create unique index np_one_owner on public.np_roles(role) where role='owner';
create function public.np_limit_roles() returns trigger language plpgsql set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(834761);
 if (select count(*) from public.np_roles)>=3 and not exists(select 1 from public.np_roles where user_id=new.user_id) then raise exception 'Maximum 3 administrators'; end if;
 return new;
end $$;
create trigger np_role_limit before insert on public.np_roles for each row execute function public.np_limit_roles();
create table public.np_settings (
 single_row boolean primary key default true check(single_row),
 registration_enabled boolean not null default false
);
insert into public.np_settings(single_row,registration_enabled) values(true,false);
create function public.np_valid_prizes(p int[],capacity int) returns boolean language sql immutable set search_path='' as $$
 select p is not null and coalesce(array_ndims(p),1)=1 and cardinality(p)<=capacity
  and not exists(select 1 from unnest(p) as x where x is null or x<1 or x>9999999)
$$;
create table public.np_tournaments (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 2 and 100),
 kit text not null check(kit in ('OP','BEAST','Vanilla','UHC','NPOT','SMP','Axe','SpearMace')),
 team_size int not null check(team_size in (1,2)), capacity int not null check(capacity in (2,4,8,16,32)),
 starts_at timestamptz, servers text[] not null check(cardinality(servers) between 0 and 12),
 prizes int[] not null default '{}' check(public.np_valid_prizes(prizes,capacity)),
 archive_key text unique check(archive_key in ('op','beast')),
 archive_date date,
 check((archive_key is null and archive_date is null and starts_at is not null and cardinality(servers)>0) or (archive_key is not null and archive_date is not null and status='completed')),
 status text not null default 'open' check(status in ('open','checkin','live','completed')),
 created_at timestamptz not null default now()
);
create table public.np_entries (
 id uuid primary key default gen_random_uuid(), tournament_id uuid not null references public.np_tournaments(id),
 captain uuid not null references public.np_profiles(id), partner uuid references public.np_profiles(id),
 captain_nick text not null, partner_nick text, server text not null,
 state text not null check(state in ('invited','accepted','ready','declined')),
 created_at timestamptz not null default now(), check(partner is null or partner<>captain)
);
create unique index np_one_active_captain on public.np_entries(tournament_id,captain) where state<>'declined';
create unique index np_one_active_partner on public.np_entries(tournament_id,partner) where state in ('accepted','ready') and partner is not null;
create index np_entry_tournament_state on public.np_entries(tournament_id,state);
create index np_entry_captain on public.np_entries(captain);
create index np_entry_partner on public.np_entries(partner);
create table public.np_matches (
 id uuid primary key default gen_random_uuid(), tournament_id uuid not null references public.np_tournaments(id),
 round int not null, slot int not null, a uuid references public.np_entries(id), b uuid references public.np_entries(id),
 a_name text, b_name text, winner uuid references public.np_entries(id),
 score_a int, score_b int, unique(tournament_id,round,slot),
 check(round>=0 and slot>=1), check(a is null or b is null or a<>b),
 check(winner is null or winner=a or winner=b),
 check((winner is null and score_a is null and score_b is null) or
       (winner is not null and score_a is not null and score_b is not null and score_a between 0 and 99 and score_b between 0 and 99 and score_a<>score_b
        and ((score_a>score_b and winner=a) or (score_b>score_a and winner=b))))
);
create table public.np_reports (
 match_id uuid not null references public.np_matches(id), reporter uuid not null references public.np_profiles(id),
 score_a int not null check(score_a between 0 and 99), score_b int not null check(score_b between 0 and 99),
 note text not null default '' check(length(note)<=300), created_at timestamptz not null default now(),
 primary key(match_id,reporter)
);
create table public.np_announcements (
 id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 2 and 100),
 body text not null check(length(body)<=1000), created_at timestamptz not null default now()
);
create table public.np_audit (
 id bigint generated always as identity primary key, actor uuid not null, action text not null,
 target uuid not null, created_at timestamptz not null default now()
);
-- No browser writes to roles, entries, matches, reports or audit tables.
alter table public.np_settings enable row level security;
alter table public.np_profiles enable row level security;
alter table public.np_roles enable row level security;
alter table public.np_tournaments enable row level security;
alter table public.np_entries enable row level security;
alter table public.np_matches enable row level security;
alter table public.np_reports enable row level security;
alter table public.np_announcements enable row level security;
alter table public.np_audit enable row level security;
revoke all on public.np_settings,public.np_profiles, public.np_roles, public.np_tournaments, public.np_entries, public.np_matches, public.np_reports, public.np_announcements, public.np_audit from public, anon, authenticated;
grant select on public.np_settings,public.np_tournaments,public.np_matches,public.np_announcements to anon,authenticated;
grant select on public.np_profiles,public.np_roles,public.np_entries,public.np_reports,public.np_audit to authenticated;
-- Only a verified email holder can write player data; staff must additionally present AAL2.
create function public.np_verified() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null)
$$;
create function public.np_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select public.np_verified() and coalesce(auth.jwt()->>'aal'='aal2',false)
  and exists(select 1 from public.np_roles where user_id=auth.uid())
$$;
create policy np_settings_read on public.np_settings for select to anon,authenticated using(true);
create policy np_profile_read on public.np_profiles for select to authenticated using(id=auth.uid());
create policy np_role_read on public.np_roles for select to authenticated using(user_id=auth.uid());
create policy np_tournament_read on public.np_tournaments for select to anon,authenticated using(true);
create policy np_entry_read on public.np_entries for select to authenticated using(captain=auth.uid() or partner=auth.uid() or public.np_is_admin());
create policy np_match_read on public.np_matches for select to anon,authenticated using(true);
create policy np_report_read on public.np_reports for select to authenticated using(reporter=auth.uid() or public.np_is_admin());
create policy np_announcement_read on public.np_announcements for select to anon,authenticated using(true);
create policy np_audit_read on public.np_audit for select to authenticated using(public.np_is_admin());
create function public.np_set_profile(p_nick text,p_telegram text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.np_verified() then raise exception 'Подтвердите электронную почту'; end if;
 if not exists(select 1 from public.np_profiles where id=auth.uid())
    and not exists(select 1 from public.np_roles where user_id=auth.uid())
    and not exists(select 1 from public.np_settings where single_row and registration_enabled)
 then raise exception 'Регистрация новых игроков ещё закрыта'; end if;
 if exists(select 1 from public.np_profiles where id=auth.uid() and lower(nick)<>lower(p_nick)) then raise exception 'Изменение ника требует проверки администратором'; end if;
 insert into public.np_profiles(id,nick,telegram) values(auth.uid(),trim(p_nick),nullif(trim(p_telegram),''))
 on conflict(id) do update set telegram=excluded.telegram;
end $$;
create function public.np_counts() returns table(tournament_id uuid,used bigint) language sql stable security definer set search_path='' as $$
 select e.tournament_id,count(*) from public.np_entries e where e.state in ('invited','accepted','ready') group by e.tournament_id
$$;
create function public.np_join(p_tid uuid,p_server text,p_partner text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare t public.np_tournaments; me public.np_profiles; teammate public.np_profiles; result uuid;
begin
 select * into t from public.np_tournaments where id=p_tid for update;
 if not public.np_verified() or not found or t.status<>'open' then raise exception 'Регистрация закрыта'; end if;
 select * into me from public.np_profiles where id=auth.uid();
 if not found then raise exception 'Заполните профиль'; end if;
 if not coalesce(p_server=any(t.servers),false) then raise exception 'Выберите доступный сервер'; end if;
 if t.team_size=2 then
  select * into teammate from public.np_profiles where lower(nick)=lower(trim(p_partner));
  if not found or teammate.id=me.id then raise exception 'Укажите ник другого зарегистрированного игрока'; end if;
 end if;
 -- Pending invitations do not lock the invited player out of other teams.
 if exists(select 1 from public.np_entries where tournament_id=p_tid and state<>'declined'
   and (captain in (me.id,teammate.id) or (state in ('accepted','ready') and partner in (me.id,teammate.id))))
 then raise exception 'Один из игроков уже записан'; end if;
 if (select count(*) from public.np_entries where tournament_id=p_tid and state<>'declined')>=t.capacity then raise exception 'Нет свободных мест'; end if;
 update public.np_entries set state='declined' where tournament_id=p_tid and partner=me.id and state='invited';
 insert into public.np_entries(tournament_id,captain,partner,captain_nick,partner_nick,server,state)
 values(p_tid,me.id,teammate.id,me.nick,teammate.nick,p_server,case when t.team_size=2 then 'invited' else 'accepted' end) returning id into result;
 return result;
end $$;
create function public.np_respond(p_entry uuid,p_accept boolean) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid; t public.np_tournaments;
begin
 select tournament_id into tid from public.np_entries where id=p_entry;
 select * into t from public.np_tournaments where id=tid for update;
 if not found or not public.np_verified() or t.status<>'open' or p_accept is null then raise exception 'Регистрация закрыта'; end if;
 if p_accept and exists(select 1 from public.np_entries where tournament_id=tid and id<>p_entry
  and state<>'declined' and (captain=auth.uid() or (state in ('accepted','ready') and partner=auth.uid())))
 then raise exception 'Вы уже записаны в другой команде'; end if;
 update public.np_entries set state=case when p_accept then 'accepted' else 'declined' end where id=p_entry and partner=auth.uid() and state='invited';
 if not found then raise exception 'Приглашение недоступно'; end if;
 if p_accept then update public.np_entries set state='declined' where tournament_id=tid and id<>p_entry and partner=auth.uid() and state='invited'; end if;
end $$;
create function public.np_cancel(p_entry uuid) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid; t public.np_tournaments;
begin
 select tournament_id into tid from public.np_entries where id=p_entry;
 select * into t from public.np_tournaments where id=tid for update;
 if not found or not public.np_verified() or t.status not in ('open','checkin') then raise exception 'Отмена недоступна'; end if;
 update public.np_entries set state='declined' where id=p_entry and auth.uid() in(captain,partner) and state<>'declined';
 if not found then raise exception 'Нет доступа к заявке'; end if;
end $$;
create function public.np_ready(p_entry uuid) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid; t public.np_tournaments;
begin
 select tournament_id into tid from public.np_entries where id=p_entry;
 select * into t from public.np_tournaments where id=tid for update;
 if not found or not public.np_verified() or t.status<>'checkin' then raise exception 'Подтверждение готовности ещё не открыто'; end if;
 update public.np_entries set state='ready' where id=p_entry and captain=auth.uid() and state='accepted';
 if not found then raise exception 'Доступно только капитану подтверждённой команды'; end if;
end $$;
create function public.np_create(p_title text,p_kit text,p_size int,p_capacity int,p_start timestamptz,p_servers text[],p_prizes int[]) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав'; end if;
 if p_servers is null or cardinality(p_servers) not between 1 and 12
   or exists(select 1 from unnest(p_servers) as s where s is null or length(trim(s)) not between 1 and 60)
   or (select count(distinct lower(trim(s))) from unnest(p_servers) as s)<>cardinality(p_servers)
 then raise exception 'Некорректные или повторяющиеся серверы'; end if;
 if not public.np_valid_prizes(p_prizes,p_capacity) then raise exception 'Некорректные призовые'; end if;
 insert into public.np_tournaments(title,kit,team_size,capacity,starts_at,servers,prizes)
 values(trim(p_title),p_kit,p_size,p_capacity,p_start,p_servers,p_prizes) returning id into result;
 insert into public.np_audit(actor,action,target) values(auth.uid(),'create',result);
 return result;
end $$;
create function public.np_edit_prizes(p_tid uuid,p_prizes int[]) returns void language plpgsql security definer set search_path='' as $$
declare t public.np_tournaments;
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав — требуется 2FA'; end if;
 select * into t from public.np_tournaments where id=p_tid for update;
 if not found or t.archive_key is not null or t.status not in ('open','checkin') then raise exception 'Редактировать призовые можно до старта турнира'; end if;
 if not public.np_valid_prizes(p_prizes,t.capacity) then raise exception 'Некорректные призовые'; end if;
 update public.np_tournaments set prizes=p_prizes where id=p_tid;
 insert into public.np_audit(actor,action,target) values(auth.uid(),'edit_prizes',p_tid);
end $$;
create function public.np_checkin(p_tid uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав'; end if;
 update public.np_tournaments set status='checkin' where id=p_tid and status='open';
 if not found then raise exception 'Неверный этап'; end if;
 update public.np_entries set state='declined' where tournament_id=p_tid and state='invited';
 insert into public.np_audit(actor,action,target) values(auth.uid(),'checkin',p_tid);
end $$;
create function public.np_start(p_tid uuid) returns void language plpgsql security definer set search_path='' as $$
declare t public.np_tournaments; ids uuid[]; labels text[]; n int; r int:=1; slots int; i int;
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав'; end if;
 select * into t from public.np_tournaments where id=p_tid for update;
 if not found or t.status<>'checkin' then raise exception 'Сначала откройте подтверждение готовности'; end if;
 select array_agg(id order by order_key),array_agg(captain_nick||coalesce(' + '||partner_nick,'') order by order_key) into ids,labels from (select *,random() order_key from public.np_entries where tournament_id=p_tid and state='ready') q;
 n:=coalesce(cardinality(ids),0);
 if n not in (2,4,8,16,32) then raise exception 'Для этой версии нужно 2, 4, 8, 16 или 32 готовых участника/команды'; end if;
 if cardinality(t.prizes)>n then raise exception 'Число призовых мест больше числа готовых команд'; end if;
 update public.np_entries set state='declined' where tournament_id=p_tid and state<>'ready';
 slots:=n/2;
 while slots>=1 loop
  for i in 1..slots loop
   insert into public.np_matches(tournament_id,round,slot,a,b,a_name,b_name) values(p_tid,r,i,case when r=1 then ids[2*i-1] end,case when r=1 then ids[2*i] end,case when r=1 then labels[2*i-1] end,case when r=1 then labels[2*i] end);
  end loop;
  slots:=slots/2; r:=r+1;
 end loop;
 if n>=4 then insert into public.np_matches(tournament_id,round,slot) values(p_tid,0,1); end if;
 update public.np_tournaments set status='live' where id=p_tid;
 insert into public.np_audit(actor,action,target) values(auth.uid(),'start',p_tid);
end $$;
create function public.np_report(p_match uuid,p_a int,p_b int,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
 select tournament_id into tid from public.np_matches where id=p_match;
 perform 1 from public.np_tournaments where id=tid and status='live' for update;
 if not found or not public.np_verified() or p_a is null or p_b is null or p_a=p_b or p_a not between 0 and 99 or p_b not between 0 and 99 or not exists(select 1 from public.np_matches m join public.np_entries e on e.id in(m.a,m.b) where m.id=p_match and m.a is not null and m.b is not null and m.winner is null and auth.uid() in(e.captain,e.partner)) then raise exception 'Недоступный результат'; end if;
 insert into public.np_reports(match_id,reporter,score_a,score_b,note) values(p_match,auth.uid(),p_a,p_b,coalesce(p_note,'')) on conflict(match_id,reporter) do update set score_a=excluded.score_a,score_b=excluded.score_b,note=excluded.note,created_at=now();
end $$;
create function public.np_score(p_match uuid,p_a int,p_b int) returns void language plpgsql security definer set search_path='' as $$
declare m public.np_matches; t public.np_tournaments; tid uuid; w uuid; l uuid; wn text; ln text; last_round int;
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав'; end if;
 select tournament_id into tid from public.np_matches where id=p_match;
 select * into t from public.np_tournaments where id=tid for update;
 select * into m from public.np_matches where id=p_match for update;
 if not found or t.status<>'live' or m.winner is not null or m.a is null or m.b is null then raise exception 'Матч недоступен или уже завершён'; end if;
 if p_a is null or p_b is null or p_a=p_b or p_a not between 0 and 99 or p_b not between 0 and 99 then raise exception 'Некорректный счёт'; end if;
 if p_a>p_b then w:=m.a; l:=m.b; wn:=m.a_name; ln:=m.b_name; else w:=m.b; l:=m.a; wn:=m.b_name; ln:=m.a_name; end if;
 update public.np_matches set winner=w,score_a=p_a,score_b=p_b where id=p_match;
 select max(round) into last_round from public.np_matches where tournament_id=tid;
 if m.round>0 and m.round<last_round then
  if mod(m.slot,2)=1 then update public.np_matches set a=w,a_name=wn where tournament_id=tid and round=m.round+1 and slot=(m.slot+1)/2;
  else update public.np_matches set b=w,b_name=wn where tournament_id=tid and round=m.round+1 and slot=(m.slot+1)/2; end if;
  if m.round=last_round-1 then
   if m.slot=1 then update public.np_matches set a=l,a_name=ln where tournament_id=tid and round=0;
   else update public.np_matches set b=l,b_name=ln where tournament_id=tid and round=0; end if;
  end if;
 end if;
 if not exists(select 1 from public.np_matches where tournament_id=tid and winner is null) then update public.np_tournaments set status='completed' where id=tid; end if;
 insert into public.np_audit(actor,action,target) values(auth.uid(),'score',p_match);
end $$;
create function public.np_announce(p_title text,p_body text) returns void language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not public.np_is_admin() then raise exception 'Недостаточно прав'; end if;
 insert into public.np_announcements(title,body) values(trim(p_title),trim(p_body)) returning id into result;
 insert into public.np_audit(actor,action,target) values(auth.uid(),'announce',result);
end $$;
-- Revoke PUBLIC/default API execution privileges, including trigger/internal helpers.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace
           where n.nspname='public' and left(p.proname,3)='np_' loop
  execute format('revoke all on function %s from public, anon, authenticated',f.sig);
 end loop;
end $$;
grant execute on function public.np_counts() to anon,authenticated;
grant execute on function public.np_is_admin() to authenticated;
grant execute on function public.np_set_profile(text,text),public.np_join(uuid,text,text),
 public.np_respond(uuid,boolean),public.np_cancel(uuid),public.np_ready(uuid),
 public.np_create(text,text,int,int,timestamptz,text[],int[]),public.np_edit_prizes(uuid,int[]),
 public.np_checkin(uuid),public.np_start(uuid),public.np_report(uuid,int,int,text),
 public.np_score(uuid,int,int),public.np_announce(text,text) to authenticated;
-- Read-only archived tournaments; actual final standings and initial pairings in the site.
-- Archived dates are dates, not fabricated start times.
insert into public.np_tournaments(title,kit,team_size,capacity,servers,prizes,status,archive_key,archive_date) values
 ('OP 2×2','OP',2,16,'{}',array[1000,700,300],'completed','op','2026-11-28'),
 ('BEAST 1×1','BEAST',1,16,'{}',array[750,450,300],'completed','beast','2026-12-11');
-- Vanilla: not seeded into the public database; confirm actual servers, date and current registration before creating it.
-- Trusted DB owner provisions roles, using verified account UUIDs; do not insert role values from browser.
commit;
