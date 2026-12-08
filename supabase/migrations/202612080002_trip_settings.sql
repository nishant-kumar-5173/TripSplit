alter table public.trips add column settings_version integer not null default 0;

create function public.update_trip_settings(t uuid, expected integer, p jsonb) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform private.lock_trip(t,true);
 update public.trips
 set name=trim(p->>'name'), description=coalesce(left(p->>'description',1000),''),
     start_date=(p->>'start_date')::date, end_date=(p->>'end_date')::date,
     budget_minor=(p->>'budget_minor')::bigint, settings_version=settings_version+1
 where id=t and settings_version=expected;
 if not found then raise exception 'Trip settings changed. Reopen settings and retry.'; end if;
 perform private.log(t,'Trip settings updated');
end $$;

revoke all on function public.update_trip_settings(uuid,integer,jsonb) from public, anon, authenticated;
grant execute on function public.update_trip_settings(uuid,integer,jsonb) to authenticated;
