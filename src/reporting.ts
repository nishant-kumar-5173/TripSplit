import {decimal,money,type Transfer} from './finance';
import type {Snapshot} from './model';

function textCell(value:string){
 const safe=/^[\s\u0000-\u001f]*[=+\-@]|^[\t\r\n]/.test(value)?"'"+value:value;
 return '"'+safe.replaceAll('"','""')+'"';
}

export function expenseCsv(data:Snapshot){
 const names=new Map(data.members.map(member=>[member.id,member.name]));
 const rows=data.expenses.map(expense=>[
  textCell(expense.title),new Date(expense.expense_at).toISOString(),textCell(expense.category),
  data.trip.currency,decimal(expense.amount_minor),textCell(names.get(expense.paid_by_member_id)??''),
  expense.split_type,expense.is_fixed?'yes':'no',
  textCell(expense.shares.map(share=>(names.get(share.member_id)??'')+': '+decimal(share.amount_minor)).join('; ')),
  textCell(expense.notes),
 ].join(','));
 return ['Title,Expense time (UTC),Category,Currency,Amount,Paid by,Split type,Fixed cost,Participant shares,Notes',...rows].join('\r\n')+'\r\n';
}

export function settlementSummary(data:Snapshot,transfers:Transfer[]){
 const names=new Map(data.members.map(member=>[member.id,member.name]));
 return [
  data.trip.name+' · Suggested transfers',
  ...transfers.map(({from,to,amount})=>names.get(from)+' pays '+names.get(to)+' '+money(amount,data.trip.currency)),
  'Calculated from recorded payments and shares.',
 ].join('\n');
}

export function downloadExpenseCsv(data:Snapshot){
 const url=URL.createObjectURL(new Blob(['\uFEFF',expenseCsv(data)],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;
 link.download='tripsplit-expenses-'+data.trip.id.slice(0,8)+'.csv';
 link.click();
 window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
