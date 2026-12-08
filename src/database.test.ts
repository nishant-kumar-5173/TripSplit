import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import {settle,summarize} from './finance';
import {expenseCsv,settlementSummary} from './reporting';
import type {Snapshot} from './model';

const db=new PGlite();
const admin='00000000-0000-4000-8000-000000000001';
const member='00000000-0000-4000-8000-000000000002';
const outsider='00000000-0000-4000-8000-000000000003';
async function as(user:string){
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);
 await db.exec('set role authenticated');
}
async function call<T>(sql:string,params:unknown[]=[]){
 const result=await db.query<{result:T}>('select '+sql+' as result',params);
 return result.rows[0].result;
}
const snap=(id:string)=>call<Snapshot>('trip_snapshot($1)',[id]);
const create=()=>call<string>('create_trip($1)',[{name:'Group trip',origin:'Delhi',destination:'Udaipur',display_name:'Aman',start_date:'2026-12-25',end_date:'2026-12-30',currency:'INR'}]);
beforeAll(async()=>{
 await db.exec(`
 create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;
 `);
 for(const id of [admin,member,outsider]) await db.query('insert into auth.users values($1)',[id]);
 await db.exec(readFileSync('supabase/migrations/202612080001_core.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/202612080002_trip_settings.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/202612080003_lock_historical_allocations.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/202612080004_reporting_indexes.sql','utf8'));
},30000);
afterAll(()=>db.close());

describe('PostgreSQL functions and RLS',()=>{
 it('preserves a fixed advance split through a new join and settles a payer-excluded cost',async()=>{
  await as(admin);
  const id=await create(), [a]=(await snap(id)).members;
  const occurred=new Date().toISOString();
  const fixed={title:'Advance booking',amount_minor:10001,expense_at:occurred,category:'Stay',
    paid_by_member_id:a.id,split_type:'equal',is_fixed:true,shares:[{member_id:a.id}]};
  const expense=await call<string>('save_expense($1,$2)',[id,fixed]);
  const invite=await call<string>("manage_trip($1,'invite')",[id]);
  await as(member);
  await call("join_trip($1,'Neha')",[invite]);
  const joined=await snap(id);
  const n=joined.members.find(person=>person.role==='member')!;
  expect(joined.expenses.find(item=>item.id===expense)?.shares).toMatchObject([{member_id:a.id,amount_minor:10001}]);
  await as(admin);
  await expect(call('save_expense($1,$2)',[id,{...fixed,shares:[]}])).rejects.toThrow(/at least one participant/);
  await expect(call('save_expense($1,$2)',[id,{...fixed,shares:[{member_id:a.id},{member_id:a.id}]}])).rejects.toThrow(/Duplicate/);
  await call('save_expense($1,$2)',[id,{...fixed,title:'Member-only ride',expense_at:n.joined_at,is_fixed:false,category:'Transport',shares:[{member_id:n.id}]}]);
  const after=await snap(id),summary=summarize(after.members,after.expenses);
  expect(summary.total).toBe(20002);
  expect(summary.people.reduce((sum,person)=>sum+person.net,0)).toBe(0);
  expect(settle(summary.people).transfers).toEqual([{from:n.id,to:a.id,amount:10001}]);
 });
 it('creates isolated Rajasthan demos with the exact official results',async()=>{
  await as(admin);
  const id=await call<string>('create_demo()');
  expect(await call('create_demo()')).toBe(id);
  const data=await snap(id),metrics=summarize(data.members,data.expenses);
  expect(data.stops.map(s=>s.name)).toEqual(['Delhi','Jaipur','Ajmer','Pushkar','Udaipur']);
  expect(data.expenses.find(expense=>expense.title==='Hotel booking')).toMatchObject({is_fixed:true,amount_minor:900000});
  expect(metrics.total).toBe(1260000);
  expect(Object.fromEntries(metrics.people.map(p=>[p.name,[p.consumed,p.net]]))).toEqual({Aman:[410000,490000],Riya:[410000,-170000],Karan:[410000,-290000],Neha:[30000,-30000]});
  expect(settle(metrics.people).transfers.map(t=>t.amount).sort((a,b)=>a-b)).toEqual([30000,170000,290000]);
  expect(settlementSummary(data,settle(metrics.people).transfers)).toContain('Karan pays Aman ₹2,900.00');
  const [expense]=data.expenses;
  const csv=expenseCsv({...data,expenses:[{...expense,title:'=1+1',notes:'A note with "," and \n a line break'}]});
  expect(csv).toContain('"\'=1+1"');
  expect(csv).toContain('Neha: 300.00');
  expect(csv).toContain('"A note with "","" and \n a line break"');
  await as(outsider);expect(await snap(id)).toBeNull();
  expect(await call('create_demo()')).not.toBe(id);
 });
 it('enforces invite, route, membership, expense, and closure rules',async()=>{
  await as(admin);const id=await create();const initial=await snap(id);
  const invite=await call<string>("manage_trip($1,'invite')",[id]);
  await as(outsider);expect(await snap(id)).toBeNull();
  await expect(call("manage_trip($1,'close')",[id])).rejects.toThrow(/Access denied/);
  const other=await create();
  const cross=(await snap(other)).members[0].id;
  await as(member);
  expect(await call("join_trip($1,'Neha')",[invite])).toBe(id);
  expect(await call("join_trip($1,'Neha')",[invite])).toBe(id);
  const joined=await snap(id);expect(joined.members).toHaveLength(2);
  const a=joined.members.find(m=>m.role==='admin')!,n=joined.members.find(m=>m.role==='member')!;
  await expect(db.query("update public.trip_members set role='admin' where id=$1",[n.id])).rejects.toThrow(/permission denied/);
  const middle={...initial.stops[0],id:crypto.randomUUID(),name:'Ajmer'};
  const stops=[initial.stops[0],middle,initial.stops[1]];
  expect(await call('save_route($1,$2,$3,$4)',[id,0,JSON.stringify(stops),{[stops[0].id+':'+middle.id]:'train'}])).toBe(1);
  await expect(call('save_route($1,$2,$3,$4)',[id,0,JSON.stringify(stops),{}])).rejects.toThrow(/Route changed/);
  expect((await snap(id)).legs.map(x=>x.mode).sort()).toEqual(['car','train']);
  const early=new Date(Date.parse(n.joined_at)-1000).toISOString();
  const p={title:'Dinner',amount_minor:10001,expense_at:early,category:'Food',paid_by_member_id:a.id,split_type:'equal',shares:[{member_id:a.id},{member_id:n.id}],override:true};
  await expect(call('save_expense($1,$2)',[id,p])).rejects.toThrow(/admin eligibility/);
  await expect(call('save_expense($1,$2)',[id,{...p,paid_by_member_id:cross}])).rejects.toThrow(/Invalid payer/);
  await expect(call('save_expense($1,$2)',[id,{...p,shares:[{member_id:cross}]}])).rejects.toThrow(/another trip/);
  await expect(call('save_expense($1,$2)',[id,{...p,expense_at:n.joined_at,split_type:'exact',shares:[{member_id:n.id,amount_minor:1}]}])).rejects.toThrow(/sum/);
  const own=await call<string>('save_expense($1,$2)',[id,{...p,expense_at:n.joined_at}]);
  await as(admin);
  await call('save_expense($1,$2)',[id,{...p,id:own,revision:0}]);
  await as(member);
  await expect(call('save_expense($1,$2)',[id,{...p,id:own,revision:1,amount_minor:20000}])).rejects.toThrow(/admin eligibility/);
  await expect(call('save_expense($1,$2)',[id,{...p,id:own,revision:1,paid_by_member_id:n.id}])).rejects.toThrow(/admin eligibility/);
  await call('save_expense($1,$2)',[id,{...p,id:own,revision:1,title:'Dinner receipt',override:false}]);
  await as(admin);
  const settings={name:'Updated trip',start_date:'2026-12-25',end_date:'2026-12-31',budget_minor:80000};
  await call('update_trip_settings($1,$2,$3)',[id,0,settings]);
  await expect(call('update_trip_settings($1,$2,$3)',[id,0,settings])).rejects.toThrow(/settings changed/);
  expect((await snap(id)).trip.budget_minor).toBe(80000);
  await call('save_expense($1,$2)',[id,p]);
  await call("manage_trip($1,'depart',$2)",[id,n.id]);
  const departed=await snap(id),left=departed.members.find(m=>m.id===n.id)!.left_at;
  expect(departed.expenses.find(e=>e.id===own)?.shares).toHaveLength(2);
  expect(summarize(departed.members,departed.expenses).people.find(m=>m.id===n.id)!.net).toBeLessThan(0);
  await expect(call('save_expense($1,$2)',[id,{...p,expense_at:left,override:false}])).rejects.toThrow(/admin eligibility/);
  await call("manage_trip($1,'revoke')",[id]);
  await as(outsider);await expect(call("join_trip($1,'Other')",[invite])).rejects.toThrow(/expired invitation/);
  await as(admin);
  const expired=await call<string>("manage_trip($1,'invite')",[id]);
  await db.exec('reset role');
  await db.query('update public.trip_invites set expires_at=clock_timestamp() where token=$1',[expired]);
  await as(outsider);
  await expect(call("join_trip($1,'Other')",[expired])).rejects.toThrow(/expired invitation/);
  await as(admin);await call("manage_trip($1,'close')",[id]);
  await expect(call('delete_expense($1,$2,$3)',[id,own,0])).rejects.toThrow(/closed/);
  expect((await snap(id)).expenses).toHaveLength(2);
 });
});
