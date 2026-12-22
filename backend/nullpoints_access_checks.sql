-- POST-DEPLOY read-only guard checks, run only by the authorised DB owner.
-- This does not substitute for two actual browser accounts and MFA testing.
begin;
do $$
declare tab text; role_name text; priv text; fn text;
begin
 foreach tab in array array['np_settings','np_profiles','np_roles','np_tournaments','np_entries','np_matches','np_reports','np_announcements','np_audit'] loop
  if not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname=tab and c.relrowsecurity) then
    raise exception 'RLS missing: %',tab;
  end if;
  foreach role_name in array array['anon','authenticated'] loop
   foreach priv in array array['INSERT','UPDATE','DELETE','TRUNCATE'] loop
    if has_table_privilege(role_name,'public.'||tab,priv) then
     raise exception 'Unexpected write grant: % % %',role_name,tab,priv;
    end if;
   end loop;
  end loop;
 end loop;
 foreach tab in array array['np_profiles','np_roles','np_entries','np_reports','np_audit'] loop
  if has_table_privilege('anon','public.'||tab,'SELECT') then raise exception 'Anonymous private read: %',tab; end if;
 end loop;
 foreach fn in array array[
  'np_set_profile(text,text)','np_join(uuid,text,text)','np_respond(uuid,boolean)','np_cancel(uuid)','np_ready(uuid)',
  'np_create(text,text,int,int,timestamptz,text[],int[])','np_edit_prizes(uuid,int[])','np_checkin(uuid)','np_start(uuid)',
  'np_report(uuid,int,int,text)','np_score(uuid,int,int)','np_announce(text,text)'
 ] loop
  if has_function_privilege('anon','public.'||fn,'EXECUTE') then raise exception 'Anonymous RPC: %',fn; end if;
  if not has_function_privilege('authenticated','public.'||fn,'EXECUTE') then raise exception 'Missing authenticated RPC grant: %',fn; end if;
 end loop;
 if exists(select 1 from public.np_settings where single_row and registration_enabled) then raise exception 'Expected closed registration for initial deployment'; end if;
 if (select count(*) from public.np_roles)>3 then raise exception 'Too many staff roles'; end if;
end $$;
select 'Grant/RLS guard checks passed; test real users before opening registration' as result;
rollback;
