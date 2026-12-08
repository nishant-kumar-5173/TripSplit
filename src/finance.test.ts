import {describe,expect,it} from 'vitest';
import {equalShares,exactShares,exclusion,parseMoney,settle} from './finance';
import {legKey,routeModes,type Member,type Stop} from './model';

describe('integer money',()=>{
 it('parses decimal strings exactly within the supported limits',()=>{
  expect(parseMoney('100.01')).toBe(10001);
  expect(parseMoney('10000000000.00')).toBe(1_000_000_000_000);
  for(const amount of ['0','-1','1.001','1e2','10000000000.01'])expect(()=>parseMoney(amount)).toThrow();
 });
 it('allocates the remainder by stable participant ID',()=>{
  expect(equalShares(10000,['c','a','b']).map(s=>s.amount_minor)).toEqual([3334,3333,3333]);
  expect(equalShares(120,['b','a']).map(s=>s.amount_minor)).toEqual([60,60]);
  for(const ids of [[],['a','a']])expect(()=>equalShares(100,ids)).toThrow();
 });
 it('conserves every minor unit at the maximum per-expense amount',()=>{
  const max=parseMoney('10000000000.00');
  const shares=equalShares(max,['d','c','a']);
  expect(shares).toEqual([
    {member_id:'a',amount_minor:333333333334},
    {member_id:'c',amount_minor:333333333333},
    {member_id:'d',amount_minor:333333333333},
  ]);
  expect(shares.reduce((sum,share)=>sum+share.amount_minor,0)).toBe(max);
 });
 it('checks exact allocation totals and permits zero shares',()=>{
  const shares=[{member_id:'a',amount_minor:3},{member_id:'b',amount_minor:0}];
  expect(exactShares(3,shares)).toEqual(shares);
  expect(()=>exactShares(5,shares)).toThrow();
  expect(()=>exactShares(3,[{member_id:'a',amount_minor:-1},{member_id:'b',amount_minor:4}])).toThrow();
 });
});
it('treats joining as inclusive and departure as exclusive',()=>{
 const m:Member={id:'a',user_id:'a',name:'A',role:'member',joined_at:'2026-01-01T12:00:00Z',left_at:'2026-01-02T12:00:00Z'};
 expect(exclusion(m,'2026-01-01T11:59:59Z')).toMatch(/Joined/);
 expect(exclusion(m,m.joined_at)).toBe('');
 expect(exclusion(m,'2026-01-02T11:59:59Z')).toBe('');
 expect(exclusion(m,m.left_at!)).toMatch(/left/);
});
it('retains modes only on unchanged adjacent pairs',()=>{
 const stops=(ids:string[]):Stop[]=>ids.map(id=>({id,name:id,arrival_at:null,departure_at:null,latitude:null,longitude:null,notes:''}));
 const previous={[legKey('a','b')]:'train',[legKey('b','c')]:'bus'} as const;
 expect(routeModes(stops(['a','x','b','c']),previous)).toEqual({'a:x':'car','x:b':'car','b:c':'bus'});
 expect(routeModes(stops(['a','c','b']),previous)).toEqual({'a:c':'car','c:b':'car'});
});
describe('settlements',()=>{
 it('finds a four-transfer solution where largest-first greedy needs five',()=>{
  const result=settle([8,7,5,-10,-8,-2].map((net,i)=>({id:String(i),net})));
  expect(result.optimal).toBe(true);
  // A two-person group cancels exactly. The remaining four require three transfers.
  expect(result.transfers).toHaveLength(4);
 });
 it('settles deterministic random balances without overcharging',()=>{
  let seed=179;
  for(let n=2;n<=35;n++){
   const values=Array.from({length:n-1},()=>{seed=(seed*16807)%2147483647;return seed%401-200});
   values.push(-values.reduce((a,b)=>a+b,0));
   const people=values.map((net,i)=>({id:String(i),net}));
   const result=settle(people);
   const remaining=new Map(people.map(p=>[p.id,p.net]));
   for(const t of result.transfers){
    expect(remaining.get(t.from)).toBeLessThanOrEqual(-t.amount);
    expect(remaining.get(t.to)).toBeGreaterThanOrEqual(t.amount);
    remaining.set(t.from,remaining.get(t.from)!+t.amount);
    remaining.set(t.to,remaining.get(t.to)!-t.amount);
   }
   expect([...remaining.values()].every(n=>n===0)).toBe(true);
   expect(result.transfers.length).toBeLessThanOrEqual(n-1);
   expect(result.optimal).toBe(values.filter(Boolean).length<=12);
   expect(settle([...people].reverse())).toEqual(result);
  }
 });
 it('cancels already-netted circular debts',()=>expect(settle([{id:'a',net:0},{id:'b',net:0}]).transfers).toEqual([]));
});
