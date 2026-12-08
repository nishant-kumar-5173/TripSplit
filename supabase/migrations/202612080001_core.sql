create table public.trips (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id),
 name text not null check(length(trim(name)) between 1 and 100), description text not null default '',
 start_date date not null, end_date date not null check(end_date >= start_date),
 currency text not null check(currency in ('INR','USD','EUR','GBP')),
 budget_minor bigint check(budget_minor between 1 and 1000000000000),
 route_version integer not null default 0, closed_at timestamptz, is_demo boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.trip_members (
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 user_id uuid references auth.users, name text not null check(length(trim(name)) between 1 and 80),
 role text not null check(role in ('admin','member')), joined_at timestamptz not null default now(),
 left_at timestamptz check(left_at >= joined_at), unique(trip_id,user_id), unique(trip_id,id)
);
create table public.trip_invites (
 token uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 expires_at timestamptz not null default (now()+interval '7 days'), revoked_at timestamptz
);
create index on public.trip_members(user_id);
create index on public.trip_invites(trip_id);
create table public.stops (
 id uuid primary key, trip_id uuid not null references public.trips on delete cascade,
 position integer not null check(position >= 0), name text not null check(length(trim(name)) between 1 and 120),
 arrival_at timestamptz, departure_at timestamptz, notes text not null default '',
 latitude double precision check(latitude between -90 and 90), longitude double precision check(longitude between -180 and 180),
 check((latitude is null) = (longitude is null)), check(departure_at >= arrival_at),
 unique(trip_id,position), unique(trip_id,id)
);
create table public.route_legs (
 trip_id uuid not null references public.trips on delete cascade, from_stop_id uuid not null, to_stop_id uuid not null,
 mode text not null check(mode in ('car','bus','train','flight','bike','walk')),
 primary key(trip_id,from_stop_id), unique(trip_id,to_stop_id),
 foreign key(trip_id,from_stop_id) references public.stops(trip_id,id) on delete cascade,
 foreign key(trip_id,to_stop_id) references public.stops(trip_id,id) on delete cascade
);
create table public.expenses (
 id uuid primary key default gen_random_uuid(), trip_id uuid not null references public.trips on delete cascade,
 title text not null check(length(trim(title)) between 1 and 120), amount_minor bigint not null check(amount_minor between 1 and 1000000000000),
 category text not null check(category in ('Stay','Food','Transport','Activities','Shopping','Other')),
 expense_at timestamptz not null, paid_by_member_id uuid not null, split_type text not null check(split_type in ('equal','exact')),
 is_fixed boolean not null default false, notes text not null default '', created_by uuid not null references auth.users,
 revision integer not null default 0, unique(trip_id,id),
 foreign key(trip_id,paid_by_member_id) references public.trip_members(trip_id,id)
);
create table public.expense_splits (
 trip_id uuid not null, expense_id uuid not null, member_id uuid not null, amount_minor bigint not null check(amount_minor >= 0),
 primary key(expense_id,member_id),
 foreign key(trip_id,expense_id) references public.expenses(trip_id,id) on delete cascade,
 foreign key(trip_id,member_id) references public.trip_members(trip_id,id)
);
create table public.activity_logs (
 id bigint generated always as identity primary key, trip_id uuid not null references public.trips on delete cascade,
 actor_id uuid not null references auth.users, action text not null, created_at timestamptz not null default now()
);
create index on public.activity_logs(trip_id,created_at desc);

create schema if not exists private;
create function private.can_read(t uuid) returns boolean language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.trip_members where trip_id=t and user_id=auth.uid());
$$;
create function private.lock_trip(t uuid, admin_only boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare member_role text; closed timestamptz;
begin
 select role into member_role from public.trip_members where trip_id=t and user_id=auth.uid() and left_at is null;
 if member_role is null or (admin_only and member_role <> 'admin') then raise exception 'Access denied'; end if;
 select closed_at into closed from public.trips where id=t for update;
 if closed is not null then raise exception 'This trip is closed'; end if;
 select role into member_role from public.trip_members where trip_id=t and user_id=auth.uid() and left_at is null;
 if member_role is null or (admin_only and member_role <> 'admin') then raise exception 'Access denied'; end if;
 return member_role;
end $$;
create function private.log(t uuid, a text) returns void language sql set search_path='' as $$
 insert into public.activity_logs(trip_id,actor_id,action) values(t,auth.uid(),a);
$$;

do $$
declare table_name text;
begin
 foreach table_name in array array['trips','trip_members','trip_invites','stops','route_legs','expenses','expense_splits','activity_logs'] loop
   execute format('alter table public.%I enable row level security',table_name);
   execute format('revoke all on public.%I from anon, authenticated',table_name);
   if table_name <> 'trip_invites' then
     execute format('grant select on public.%I to authenticated',table_name);
     execute format('create policy trip_read on public.%I for select to authenticated using (private.can_read(%I))',
       table_name, case when table_name='trips' then 'id' else 'trip_id' end);
   end if;
 end loop;
end $$;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.can_read(uuid) to authenticated;

create function public.create_trip(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid; a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 insert into public.trips(owner_id,name,description,start_date,end_date,currency,budget_minor)
 values(auth.uid(),trim(p->>'name'),coalesce(left(p->>'description',1000),''),(p->>'start_date')::date,(p->>'end_date')::date,p->>'currency',(p->>'budget_minor')::bigint) returning id into t;
 insert into public.trip_members(trip_id,user_id,name,role) values(t,auth.uid(),trim(p->>'display_name'),'admin');
 insert into public.stops(id,trip_id,position,name) values(a,t,0,trim(p->>'origin')),(b,t,1,trim(p->>'destination'));
 insert into public.route_legs values(t,a,b,'car');
 perform private.log(t,'Trip created');
 return t;
end $$;

create function public.manage_trip(t uuid, command text, target uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare token_value uuid;
begin
 perform private.lock_trip(t,true);
 case command
 when 'invite' then
   if exists(select 1 from public.trips where id=t and is_demo) then raise exception 'Demo trips are isolated'; end if;
   update public.trip_invites set revoked_at=now() where trip_id=t and revoked_at is null;
   insert into public.trip_invites(trip_id) values(t) returning token into token_value;
 when 'revoke' then update public.trip_invites set revoked_at=now() where trip_id=t and revoked_at is null;
 when 'depart' then
   update public.trip_members set left_at=now() where trip_id=t and id=target and role='member' and left_at is null;
   if not found then raise exception 'Active member not found'; end if;
 when 'close' then update public.trips set closed_at=now() where id=t;
 else raise exception 'Unknown action';
 end case;
 perform private.log(t,case command when 'invite' then 'Invitation created' when 'revoke' then 'Invitations revoked' when 'depart' then 'Member marked departed' else 'Trip closed' end);
 return token_value;
end $$;

create function public.join_trip(code uuid, display_name text) returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 select trip_id into t from public.trip_invites where token=code;
 if t is null then raise exception 'Invalid or expired invitation'; end if;
 perform 1 from public.trips where id=t for update;
 if not exists(select 1 from public.trip_invites where token=code and revoked_at is null and expires_at>clock_timestamp()) then
   raise exception 'Invalid or expired invitation';
 end if;
 if exists(select 1 from public.trip_members where trip_id=t and user_id=auth.uid() and left_at is not null) then raise exception 'Membership has ended'; end if;
 if exists(select 1 from public.trip_members where trip_id=t and user_id=auth.uid()) then return t; end if;
 if exists(select 1 from public.trips where id=t and closed_at is not null) then raise exception 'This trip is closed'; end if;
 insert into public.trip_members(trip_id,user_id,role,name,joined_at) values(t,auth.uid(),'member',trim(display_name),clock_timestamp());
 perform private.log(t,'Member joined');
 return t;
end $$;

create function public.save_route(t uuid, expected integer, p jsonb, modes jsonb) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer; current_version integer; stop_row jsonb; position_value integer:=0; previous_id uuid; next_id uuid;
 mode_value text; old_modes jsonb;
begin
 perform private.lock_trip(t);
 select route_version into current_version from public.trips where id=t;
 if expected is distinct from current_version then raise exception 'Route changed. Review the latest route and retry.'; end if;
 n:=jsonb_array_length(p);
 if n is null or n<2 or n>500 then raise exception 'Choose between 2 and 500 stops'; end if;
 select coalesce(jsonb_object_agg(from_stop_id::text||':'||to_stop_id::text,mode),'{}') into old_modes from public.route_legs where trip_id=t;
 delete from public.stops where trip_id=t;
 for stop_row in select value from jsonb_array_elements(p) loop
   next_id:=(stop_row->>'id')::uuid;
   insert into public.stops values(next_id,t,position_value,trim(stop_row->>'name'),(stop_row->>'arrival_at')::timestamptz,
     (stop_row->>'departure_at')::timestamptz,coalesce(left(stop_row->>'notes',1000),''),(stop_row->>'latitude')::float8,(stop_row->>'longitude')::float8);
   if previous_id is not null then
     mode_value:=coalesce(modes->>(previous_id::text||':'||next_id::text),old_modes->>(previous_id::text||':'||next_id::text),'car');
     insert into public.route_legs values(t,previous_id,next_id,mode_value);
   end if;
   previous_id:=next_id; position_value:=position_value+1;
 end loop;
 update public.trips set route_version=current_version+1 where id=t;
 perform private.log(t,'Itinerary updated');
 return current_version+1;
end $$;

create function public.save_expense(t uuid, p jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare role_value text; e uuid; payer uuid; total bigint; occurred timestamptz; method text; n integer;
 invalid_count integer; share_total numeric; allocated jsonb; override_used boolean; old_exp public.expenses;
begin
 role_value:=private.lock_trip(t);
 e:=(p->>'id')::uuid; payer:=(p->>'paid_by_member_id')::uuid; total:=(p->>'amount_minor')::bigint;
 occurred:=(p->>'expense_at')::timestamptz; method:=p->>'split_type';
 if total is null or total<1 or total>1000000000000 or occurred is null or method is null or method not in ('equal','exact') then raise exception 'Invalid expense'; end if;
 if not exists(select 1 from public.trip_members where id=payer and trip_id=t) then raise exception 'Invalid payer'; end if;
 n:=jsonb_array_length(p->'shares');
 if n is null or n<1 or n>500 then raise exception 'Choose at least one participant'; end if;
 if e is not null then
   select * into old_exp from public.expenses where id=e and trip_id=t;
   if not found or (role_value<>'admin' and old_exp.created_by<>auth.uid()) then raise exception 'Access denied'; end if;
   if old_exp.revision is distinct from (p->>'revision')::integer then raise exception 'Expense changed. Reopen it and retry.'; end if;
 end if;
 if (select count(distinct (value->>'member_id')::uuid) from jsonb_array_elements(p->'shares'))<>n then raise exception 'Duplicate or missing participant'; end if;
 select count(*) filter(where m.id is null),
   coalesce(bool_or((occurred<m.joined_at or occurred>=m.left_at) and not (
     old_exp.expense_at is not distinct from occurred and exists(select 1 from public.expense_splits s where s.expense_id=e and s.member_id=m.id)
   )),false)
 into invalid_count,override_used
 from jsonb_array_elements(p->'shares') j left join public.trip_members m on m.id=(j.value->>'member_id')::uuid and m.trip_id=t;
 if invalid_count>0 then raise exception 'Participant belongs to another trip'; end if;
 if override_used and (role_value<>'admin' or (p->>'override')::boolean is distinct from true) then raise exception 'An explicit admin eligibility override is required'; end if;
 select jsonb_agg(jsonb_build_object('member',member,'amount',allocated_amount)),sum(allocated_amount)
 into allocated,share_total from (
   select (value->>'member_id')::uuid member,
     case when method='equal' then total/n + case when row_number() over(order by (value->>'member_id')::uuid)<=total%n then 1 else 0 end
     else coalesce((value->>'amount_minor')::bigint,-1) end allocated_amount
   from jsonb_array_elements(p->'shares')
 ) shares;
 if share_total<>total or exists(select 1 from jsonb_array_elements(allocated) where (value->>'amount')::bigint<0) then raise exception 'Exact shares must be nonnegative and sum to the expense'; end if;
 if e is null then
   if (select count(*) from public.expenses where trip_id=t)>=5000 then raise exception 'This trip has reached its expense limit'; end if;
   insert into public.expenses(trip_id,title,amount_minor,category,expense_at,paid_by_member_id,split_type,is_fixed,notes,created_by)
   values(t,trim(p->>'title'),total,p->>'category',occurred,payer,method,coalesce((p->>'is_fixed')::boolean,false),coalesce(left(p->>'notes',1000),''),auth.uid()) returning id into e;
 else
   update public.expenses set title=trim(p->>'title'),amount_minor=total,category=p->>'category',expense_at=occurred,
    paid_by_member_id=payer,split_type=method,is_fixed=coalesce((p->>'is_fixed')::boolean,false),notes=coalesce(left(p->>'notes',1000),''),revision=revision+1 where id=e;
   delete from public.expense_splits where expense_id=e;
 end if;
 insert into public.expense_splits select t,e,(value->>'member')::uuid,(value->>'amount')::bigint from jsonb_array_elements(allocated);
 perform private.log(t,case when override_used then 'Expense saved with admin eligibility override' else 'Expense saved' end);
 return e;
end $$;

create function public.delete_expense(t uuid, e uuid, expected integer) returns void
language plpgsql security definer set search_path='' as $$
declare role_value text;
begin
 role_value:=private.lock_trip(t);
 delete from public.expenses where trip_id=t and id=e and revision=expected and (role_value='admin' or created_by=auth.uid());
 if not found then raise exception 'Expense changed or access denied'; end if;
 perform private.log(t,'Expense deleted');
end $$;

create function public.trip_snapshot(t uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('trip',to_jsonb(tr),'members',coalesce((select jsonb_agg(m order by m.joined_at,m.id) from public.trip_members m where m.trip_id=t),'[]'),
 'stops',coalesce((select jsonb_agg(s order by s.position) from public.stops s where s.trip_id=t),'[]'),
 'legs',coalesce((select jsonb_agg(l) from public.route_legs l where l.trip_id=t),'[]'),
 'expenses',coalesce((select jsonb_agg(to_jsonb(e)||jsonb_build_object('shares',coalesce((select jsonb_agg(s order by s.member_id) from public.expense_splits s where s.expense_id=e.id),'[]')) order by e.expense_at desc,e.id) from public.expenses e where e.trip_id=t),'[]'),
 'activity',coalesce((select jsonb_agg(a) from (select action,created_at from public.activity_logs where trip_id=t order by created_at desc,id desc limit 15) a),'[]'))
 from public.trips tr where tr.id=t;
$$;

create function public.trip_dashboard() returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('trip',tr,'destination',(select name from public.stops where trip_id=tr.id order by position desc limit 1),
 'member_count',(select count(*) from public.trip_members where trip_id=tr.id),
 'total_minor',coalesce((select sum(amount_minor) from public.expenses where trip_id=tr.id),0),
 'net_minor',coalesce((select sum(amount_minor) from public.expenses where trip_id=tr.id and paid_by_member_id=m.id),0)-
 coalesce((select sum(amount_minor) from public.expense_splits where trip_id=tr.id and member_id=m.id),0)) order by tr.created_at desc),'[]')
 from public.trips tr join public.trip_members m on m.trip_id=tr.id and m.user_id=auth.uid();
$$;

create function public.create_demo() returns uuid language plpgsql security definer set search_path='' as $$
declare t uuid; a uuid; r uuid; k uuid; n uuid; s uuid; previous_id uuid; e uuid; i integer; who uuid;
 names text[]:=array['Delhi','Jaipur','Ajmer','Pushkar','Udaipur'];
 modes text[]:=array['train','car','car','bus'];
 cities double precision[][]:=array[[28.61,77.21],[26.91,75.79],[26.45,74.64],[26.49,74.55],[24.58,73.68]];
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into t from public.trips where owner_id=auth.uid() and is_demo;
 if found then return t; end if;
 insert into public.trips(owner_id,name,description,start_date,end_date,currency,budget_minor,is_demo)
 values(auth.uid(),'Rajasthan Trip','Official judge scenario. Simulated companions illustrate how late joining affects expense eligibility.','2026-10-01','2026-10-06','INR',1800000,true) returning id into t;
 insert into public.trip_members(trip_id,user_id,name,role,joined_at) values(t,auth.uid(),'Aman','admin','2026-10-01T00:00Z') returning id into a;
 insert into public.trip_members(trip_id,name,role,joined_at) values(t,'Riya','member','2026-10-01T00:00Z') returning id into r;
 insert into public.trip_members(trip_id,name,role,joined_at) values(t,'Karan','member','2026-10-01T00:00Z') returning id into k;
 insert into public.trip_members(trip_id,name,role,joined_at) values(t,'Neha','member','2026-10-04T08:00Z') returning id into n;
 for i in 1..5 loop
  s:=gen_random_uuid();
  insert into public.stops(id,trip_id,position,name,latitude,longitude) values(s,t,i-1,names[i],cities[i][1],cities[i][2]);
  if i>1 then insert into public.route_legs values(t,previous_id,s,modes[i-1]); end if;
  previous_id:=s;
 end loop;
 insert into public.expenses(trip_id,title,amount_minor,category,expense_at,paid_by_member_id,split_type,is_fixed,created_by)
 values(t,'Hotel booking',900000,'Stay','2026-10-01T12:00Z',a,'equal',true,auth.uid()) returning id into e;
 foreach who in array array[a,r,k] loop insert into public.expense_splits values(t,e,who,300000); end loop;
 insert into public.expenses(trip_id,title,amount_minor,category,expense_at,paid_by_member_id,split_type,created_by)
 values(t,'Dinner',240000,'Food','2026-10-02T14:00Z',r,'equal',auth.uid()) returning id into e;
 foreach who in array array[a,r,k] loop insert into public.expense_splits values(t,e,who,80000); end loop;
 insert into public.expenses(trip_id,title,amount_minor,category,expense_at,paid_by_member_id,split_type,created_by)
 values(t,'Scooter rental',120000,'Transport','2026-10-04T09:00Z',k,'equal',auth.uid()) returning id into e;
 foreach who in array array[a,r,k,n] loop insert into public.expense_splits values(t,e,who,30000); end loop;
 perform private.log(t,'Rajasthan demo created');
 return t;
end $$;

do $$
declare fn text;
begin
 foreach fn in array array['create_trip(jsonb)','manage_trip(uuid,text,uuid)','join_trip(uuid,text)','save_route(uuid,integer,jsonb,jsonb)','save_expense(uuid,jsonb)','delete_expense(uuid,uuid,integer)','trip_snapshot(uuid)','trip_dashboard()','create_demo()'] loop
  execute 'revoke all on function public.'||fn||' from public, anon, authenticated';
  execute 'grant execute on function public.'||fn||' to authenticated';
 end loop;
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.activity_logs, public.trip_members, public.stops, public.route_legs, public.expenses, public.trips;
 end if;
end $$;
