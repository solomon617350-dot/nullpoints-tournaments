begin;
create table if not exists np_internal.directory_visibility(
 user_id uuid primary key references public.np_profiles(id) on delete cascade
);
alter table np_internal.directory_visibility enable row level security;
revoke all on np_internal.directory_visibility from public, anon, authenticated;
create or replace function np_internal.player_directory(p_action text default 'list',p_query text default '',p_after text default '',p_visible boolean default null)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 me uuid:=np_community.member();
 q text:=lower(btrim(coalesce(p_query,'')));
 cursor_nick text:=lower(btrim(coalesce(p_after,'')));
 listed boolean;
 result jsonb;
begin
 if q !~ '^[a-z0-9_]{0,16}$' or cursor_nick !~ '^[a-z0-9_]{0,16}$' then
  raise exception 'Неверный Minecraft-ник';
 end if;
 if p_action='visibility' then
  if p_visible is null then raise exception 'Укажи видимость'; end if;
  if p_visible then insert into np_internal.directory_visibility(user_id) values(me) on conflict do nothing;
  else delete from np_internal.directory_visibility where user_id=me; end if;
 elsif p_action not in ('state','list','detail') then raise exception 'Неизвестное действие';
 end if;
 listed:=exists(select 1 from np_internal.directory_visibility v where v.user_id=me);
 if p_action in ('state','visibility') then return jsonb_build_object('visible',listed); end if;
 if p_action='list' then
  with candidates as (
   select p.id,p.nick from public.np_profiles p
   join np_internal.directory_visibility v on v.user_id=p.id
   where lower(p.nick)>cursor_nick and strpos(lower(p.nick),q)>0
   order by lower(p.nick) limit 21
  ), cards as (
   select c.nick,coalesce(a.palette,'amethyst') palette,
    coalesce((select jsonb_agg(eq.item order by eq.slot) from np_community.equipped eq join np_community.catalog item on item.id=eq.item where eq.player=c.id),'[]'::jsonb) equipped,
    coalesce((select to_jsonb(b.selected) from np_internal.profile_badges b where b.user_id=c.id),'[]'::jsonb) badges
   from (select * from candidates order by lower(nick) limit 20) c
   left join public.np_profile_appearance a on a.user_id=c.id
  )
  select jsonb_build_object('visible',listed,'players',coalesce(jsonb_agg(to_jsonb(cards) order by lower(cards.nick)),'[]'::jsonb),
   'next',case when (select count(*) from candidates)>20 then max(lower(cards.nick)) else null end)
  into result from cards;
  return result;
 end if;
 if char_length(q)<3 then return null; end if;
 select jsonb_build_object(
   'nick',p.nick,'palette',coalesce(a.palette,'amethyst'),'skin',coalesce(a.skin,''),
   'equipped',coalesce((select jsonb_agg(eq.item order by eq.slot) from np_community.equipped eq join np_community.catalog c on c.id=eq.item where eq.player=p.id),'[]'::jsonb),
   'badges',coalesce((select to_jsonb(b.selected) from np_internal.profile_badges b where b.user_id=p.id),'[]'::jsonb),
   'stats',(select jsonb_build_object('events',count(distinct m.tournament_id),'matches',count(*),'wins',count(*) filter(where m.winner=e.id))
     from public.np_entries e join public.np_tournaments t on t.id=e.tournament_id
     join public.np_matches m on m.tournament_id=e.tournament_id and (e.id=m.a or e.id=m.b)
     where (e.captain=p.id or e.partner=p.id) and e.state in ('accepted','ready') and t.status<>'cancelled' and m.a is not null and m.b is not null and m.winner in (m.a,m.b))
 ) into result
 from public.np_profiles p join np_internal.directory_visibility v on v.user_id=p.id
 left join public.np_profile_appearance a on a.user_id=p.id
 where lower(p.nick)=q;
 return result;
end $fn$;
revoke all on function np_internal.player_directory(text,text,text,boolean) from public,anon,authenticated;
grant execute on function np_internal.player_directory(text,text,text,boolean) to authenticated;
create or replace function public.np_player_directory(p_action text default 'list',p_query text default '',p_after text default '',p_visible boolean default null)
returns jsonb language sql security invoker set search_path='' as $fn$
select np_internal.player_directory(p_action,p_query,p_after,p_visible)
$fn$;
revoke all on function public.np_player_directory(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.np_player_directory(text,text,text,boolean) to authenticated;
commit;
