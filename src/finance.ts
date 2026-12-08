import type {Currency, Expense, Member, Share} from './model';

export const amountLimit=1_000_000_000_000;
export function parseMoney(input:string, allowZero=false) {
 const match=/^(\d{1,14})(?:\.(\d{1,2}))?$/.exec(input.trim());
 if(!match) throw new Error('Enter a decimal amount with up to two decimal places.');
 const value=BigInt(match[1])*100n+BigInt((match[2]??'').padEnd(2,'0'));
 if(value>BigInt(amountLimit) || (!allowZero && value===0n)) throw new Error('Amount is outside the supported range.');
 return Number(value);
}
export const decimal=(minor:number) => (minor/100).toFixed(2);
export const money=(minor:number,currency:Currency) => new Intl.NumberFormat('en-IN',{style:'currency',currency}).format(minor/100);
function validateAllocation(total:number, ids:string[]) {
 if(!Number.isSafeInteger(total)||total<1||total>amountLimit||!ids.length||new Set(ids).size!==ids.length)
   throw new Error('Choose unique participants and a valid expense amount.');
}
export function equalShares(total:number, ids:string[]):Share[] {
 validateAllocation(total,ids);
 return [...ids].sort().map((member_id,index)=>({member_id,amount_minor:Math.floor(total/ids.length)+Number(index<total%ids.length)}));
}
export function exactShares(total:number, shares:Share[]):Share[] {
 validateAllocation(total,shares.map(share=>share.member_id));
 if(shares.some(s=>!Number.isSafeInteger(s.amount_minor)||s.amount_minor<0||s.amount_minor>total) ||
    shares.reduce((sum,s)=>sum+s.amount_minor,0)!==total) throw new Error('Exact shares must add up to the expense.');
 return shares;
}
export function exclusion(member:Member, at:string) {
 const time=Date.parse(at);
 if(time<Date.parse(member.joined_at)) return 'Joined after this expense';
 if(member.left_at && time>=Date.parse(member.left_at)) return 'Had already left';
 return '';
}
export function summarize(members:Member[], expenses:Expense[]) {
 const people=members.map(member=>({...member,paid:0,consumed:0,net:0}));
 const byId=new Map(people.map(person=>[person.id,person]));
 const categories:Record<string,number>={}, days:Record<string,number>={};
 let total=0;
 for(const expense of expenses) {
   total+=expense.amount_minor;
   categories[expense.category]=(categories[expense.category]??0)+expense.amount_minor;
   const day=new Date(expense.expense_at).toISOString().slice(0,10);
   days[day]=(days[day]??0)+expense.amount_minor;
   byId.get(expense.paid_by_member_id)!.paid+=expense.amount_minor;
   for(const share of expense.shares) byId.get(share.member_id)!.consumed+=share.amount_minor;
 }
 for(const person of people) person.net=person.paid-person.consumed;
 return {people,total,categories,days};
}
type Balance={id:string;net:number};
export type Transfer={from:string;to:string;amount:number};
function greedy(people:Balance[]):Transfer[] {
 const order=(a:Balance,b:Balance)=>Math.abs(b.net)-Math.abs(a.net)||a.id.localeCompare(b.id);
 const debtors=people.filter(p=>p.net<0).map(p=>({...p})).sort(order);
 const creditors=people.filter(p=>p.net>0).map(p=>({...p})).sort(order);
 const transfers:Transfer[]=[];
 let d=0,c=0;
 while(d<debtors.length && c<creditors.length) {
   const debtor=debtors[d],creditor=creditors[c],amount=Math.min(-debtor.net,creditor.net);
   transfers.push({from:debtor.id,to:creditor.id,amount});
   debtor.net+=amount; creditor.net-=amount;
   if(!debtor.net)d++;
   if(!creditor.net)c++;
 }
 return transfers;
}
export function settle(balances:Balance[]) {
 const people=balances.filter(p=>p.net!==0).sort((a,b)=>a.id.localeCompare(b.id));
 if(people.some(p=>!Number.isSafeInteger(p.net))||people.reduce((sum,p)=>sum+p.net,0)!==0) throw new Error('Balances must sum to zero.');
 if(people.length>12) return {optimal:false,transfers:greedy(people)};
 // Every connected settlement component is zero-sum. Maximizing those components minimizes transfers.
 const full=(1<<people.length)-1;
 const sums=new Array<number>(full+1).fill(0);
 const score=new Array<number>(full+1).fill(0);
 const chosen=new Array<number>(full+1).fill(0);
 for(let mask=1;mask<=full;mask++){
   const bit=mask&-mask;
   sums[mask]=sums[mask^bit]+people[Math.log2(bit)].net;
   if(sums[mask])continue;
   for(let group=mask;group;group=(group-1)&mask){
     if((group&bit) && sums[group]===0 && 1+score[mask^group]>score[mask]){
       score[mask]=1+score[mask^group]; chosen[mask]=group;
     }
   }
 }
 const transfers:Transfer[]=[];
 for(let mask=full;mask;mask^=chosen[mask]){
   transfers.push(...greedy(people.filter((_,i)=>chosen[mask]&(1<<i))));
 }
 return {optimal:true,transfers};
}
