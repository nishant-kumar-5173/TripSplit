-- A persisted override approves the recorded allocation and payer only.
create or replace function public.save_expense(t uuid, p jsonb) returns uuid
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
 select jsonb_agg(jsonb_build_object('member',member,'amount',allocated_amount)),sum(allocated_amount)
 into allocated,share_total from (
   select (value->>'member_id')::uuid member,
     case when method='equal' then total/n + case when row_number() over(order by (value->>'member_id')::uuid)<=total%n then 1 else 0 end
     else coalesce((value->>'amount_minor')::bigint,-1) end allocated_amount
   from jsonb_array_elements(p->'shares')
 ) shares;
 if share_total<>total or exists(select 1 from jsonb_array_elements(allocated) where (value->>'amount')::bigint<0) then raise exception 'Exact shares must be nonnegative and sum to the expense'; end if;
 select count(*) filter(where m.id is null),
   coalesce(bool_or((occurred<m.joined_at or occurred>=m.left_at) and not (
     old_exp.expense_at is not distinct from occurred
     and old_exp.paid_by_member_id is not distinct from payer
     and exists(select 1 from public.expense_splits s
                where s.expense_id=e and s.member_id=m.id and s.amount_minor=(j.value->>'amount')::bigint)
   )),false)
 into invalid_count,override_used
 from jsonb_array_elements(allocated) j left join public.trip_members m on m.id=(j.value->>'member')::uuid and m.trip_id=t;
 if invalid_count>0 then raise exception 'Participant belongs to another trip'; end if;
 if override_used and (role_value<>'admin' or (p->>'override')::boolean is distinct from true) then raise exception 'An explicit admin eligibility override is required'; end if;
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
