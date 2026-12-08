import {useId,useState} from 'react';
import {Bike,Hotel,ReceiptText,ShoppingBag,Sparkles,Utensils,Wallet} from 'lucide-react';
import {rpc} from './backend';
import {decimal,equalShares,exactShares,exclusion,money,parseMoney} from './finance';
import {categories,dateTime,utcInput,utcValue,type Expense,type Snapshot} from './model';
import {Empty,ErrorNote,Modal,useAction} from './ui';
const categoryIcons={Stay:Hotel,Food:Utensils,Transport:Bike,Activities:Sparkles,Shopping:ShoppingBag,Other:ReceiptText};

export function Expenses({data,user,editable,refresh}:{data:Snapshot;user:string;editable:boolean;refresh:()=>Promise<void>}){
 const [selected,select]=useState<Expense|null>(null),[search,setSearch]=useState(''),[category,setCategory]=useState(''),[day,setDay]=useState('');
 const filtered=data.expenses.filter(e=>e.title.toLowerCase().includes(search.toLowerCase())&&(!category||e.category===category)&&(!day||e.expense_at.slice(0,10)===day));
 const names=new Map(data.members.map(m=>[m.id,m.name]));
 const admin=data.members.some(m=>m.user_id===user&&m.role==='admin');
 return <><div className="page-head"><div><h1>Expenses</h1><p>Track each payer, participant and share.</p></div></div>
 <div className="card filters fields"><label>Search<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find an expense"/></label>
 <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Expense date (UTC)<input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label></div>
 {filtered.length?<div className="card ledger">{filtered.map(e=>{
   const Icon=categoryIcons[e.category];
   return <button className="ledger-row" key={e.id} onClick={()=>select(e)}><span className="stop-icon"><Icon size={18} aria-hidden="true"/></span><span><strong>{e.title}</strong><small>{e.category} · {names.get(e.paid_by_member_id)} paid · {e.shares.length} included</small></span><strong>{money(e.amount_minor,data.trip.currency)}</strong></button>;
 })}</div>:<Empty title={data.expenses.length?'No matching expenses':'No expenses yet'}>{data.expenses.length?<><p>Try clearing the search and date filters.</p><button className="btn outline" onClick={()=>{setSearch('');setCategory('');setDay('')}}>Clear filters</button></>:'Add a shared cost to see who paid and how it was split.'}</Empty>}
 {selected&&<ExpenseEditor key={selected.id} data={data} user={user} expense={selected} readOnly={!editable||(!admin&&selected.created_by!==user)} refresh={refresh} close={()=>select(null)}/>}</>;
}
export function ExpenseEditor({data,user,expense,readOnly=false,close,refresh}:{data:Snapshot;user:string;expense?:Expense;readOnly?:boolean;close:()=>void;refresh:()=>Promise<void>}){
 const me=data.members.find(m=>m.user_id===user);
 const [at,setAt]=useState(()=>utcInput(expense?.expense_at??new Date().toISOString()));
 const suggested=(value:string)=>data.members.filter(m=>!exclusion(m,value)).map(m=>m.id);
 const [members,setMembers]=useState<string[]>(()=>expense?expense.shares.map(s=>s.member_id):suggested(new Date().toISOString()));
 const [method,setMethod]=useState(expense?.split_type??'equal');
 const [exactInputs,setExactInputs]=useState<Record<string,string>>(()=>Object.fromEntries((expense?.shares??[]).map(share=>[share.member_id,decimal(share.amount_minor)])));
 const [amountInput,setAmountInput]=useState(expense?decimal(expense.amount_minor):'');
 const [confirmOverride,setOverride]=useState(false),[deleting,setDeleting]=useState(false);
 const action=useAction();
 const participantHintId=useId();
 const [payer,setPayer]=useState(expense?.paid_by_member_id??me?.id??'');
 const sameDate=!!expense&&at===utcInput(expense.expense_at);
 const occurred=sameDate?expense.expense_at:utcValue(at);
 const historical=(id:string)=>sameDate?expense?.shares.find(s=>s.member_id===id):undefined;
 const currency=data.trip.currency;
 const title=expense?(readOnly?'Expense details':'Edit expense'):'Add expense';
 const preview=new Map<string,number>();
 let remaining:number|null=null;
 if(members.length&&amountInput){
   try{
     const total=parseMoney(amountInput);
     if(method==='equal'){
       for(const share of equalShares(total,members))preview.set(share.member_id,share.amount_minor);
     }else{
       for(const id of members)preview.set(id,parseMoney(exactInputs[id]||'0',true));
       remaining=total-[...preview.values()].reduce((sum,amount)=>sum+amount,0);
     }
   }
   catch{ /* The form validates the amount on submit. */ }
 }
 const requiresOverride=!!occurred&&data.members.some(m=>{
   if(!members.includes(m.id)||!exclusion(m,occurred))return false;
   const saved=historical(m.id);
   return !saved||payer!==expense?.paid_by_member_id||preview.get(m.id)!==saved.amount_minor;
 });
 return <Modal title={title} close={close} className="expense-dialog"><form className="stack" onSubmit={event=>{
   event.preventDefault();const fields=new FormData(event.currentTarget);
   void action.run(async()=>{
     if(deleting){await rpc('delete_expense',{t:data.trip.id,e:expense!.id,expected:expense!.revision});await refresh();close();return}
     const amount_minor=parseMoney(String(fields.get('amount')));
     if(!occurred)throw new Error('Choose the expense date and time.');
     if(requiresOverride&&me?.role!=='admin')throw new Error('Ask a trip admin to approve a change to an out-of-period share.');
     if(requiresOverride&&!confirmOverride)throw new Error('Confirm the membership eligibility override.');
     const shares=method==='equal'?equalShares(amount_minor,members):exactShares(amount_minor,members.map(member_id=>({member_id,amount_minor:parseMoney(String(fields.get('share-'+member_id)),true)})));
     await rpc('save_expense',{t:data.trip.id,p:{...Object.fromEntries(fields),id:expense?.id,revision:expense?.revision,amount_minor,expense_at:occurred,split_type:method,is_fixed:fields.has('is_fixed'),override:confirmOverride,shares}});
     await refresh();close();
   });
 }}>
 <div className="expense-body"><fieldset disabled={readOnly||deleting} className="fields plain">
 <label className="full">Expense title<input name="title" required maxLength={120} defaultValue={expense?.title}/></label>
 <label className="expense-amount">Amount ({currency})<span><Wallet size={19} aria-hidden="true"/><input name="amount" inputMode="decimal" required placeholder="0.00" value={amountInput} onChange={e=>setAmountInput(e.target.value)}/></span></label>
 <label>Category<select name="category" defaultValue={expense?.category??'Other'}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
 <label>Expense date and time (UTC)<input type="datetime-local" step="0.001" value={at} onChange={e=>{
   const next=e.target.value;setAt(next);setOverride(false);
   if(next)setMembers(suggested(utcValue(next)!));
 }} required/></label>
 <label>Paid by<select name="paid_by_member_id" value={payer} onChange={e=>{setPayer(e.target.value);setOverride(false)}}>{data.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
 <label>Split method<select value={method} onChange={e=>setMethod(e.target.value as typeof method)}><option value="equal">Equal split</option><option value="exact">Exact shares</option></select></label>
 <label className="check"><input type="checkbox" name="is_fixed" defaultChecked={expense?.is_fixed}/> Fixed or advance cost</label>
 <fieldset className="full participants" aria-describedby={participantHintId}><legend>Participants</legend>
 <p className="muted participant-hint" id={participantHintId}>{expense?'This expense shows its recorded participants.':'Suggested participants were members at the expense time. You can uncheck anyone who did not share this cost.'}</p>
 {data.members.map(m=>{
   const reason=occurred?exclusion(m,occurred):'Choose an expense date',checked=members.includes(m.id);
   return <div className="participant" data-selected={checked} key={m.id}><label className="check"><input type="checkbox" checked={checked} disabled={!!reason&&me?.role!=='admin'&&!historical(m.id)} onChange={()=>{setOverride(false);setMembers(checked?members.filter(id=>id!==m.id):[...members,m.id])}}/><span>{m.name}<small>{reason||'Eligible at the expense time'}</small></span></label>
   {checked&&(method==='exact'?<input aria-label={m.name+' exact share'} name={'share-'+m.id} required inputMode="decimal" value={exactInputs[m.id]??'0.00'} onChange={event=>setExactInputs({...exactInputs,[m.id]:event.target.value})}/>:preview.has(m.id)&&<span>{money(preview.get(m.id)!,currency)}</span>)}</div>;
 })}
 {method==='exact'&&remaining!==null&&<p className="allocation-status" aria-live="polite">{remaining===0?'Shares match the total':money(Math.abs(remaining),currency)+(remaining>0?' left to allocate':' over the total')}</p>}
 </fieldset>
 <details className="full expense-notes" open={!!expense?.notes}><summary>Notes (optional)</summary><label>Expense notes<textarea name="notes" maxLength={1000} defaultValue={expense?.notes}/></label></details>
 {!readOnly&&requiresOverride&&(me?.role==='admin'?<label className="full notice check"><input type="checkbox" checked={confirmOverride} onChange={e=>setOverride(e.target.checked)}/> I confirm including members outside their participation dates.</label>:<p className="full notice">A trip admin must approve changes to shares outside participation dates.</p>)}
 </fieldset>
 {expense&&<p className="muted expense-recorded">Recorded for {dateTime(expense.expense_at)}.</p>}</div>
 <ErrorNote error={action.error}/>
 {!readOnly&&<div className="row wrap between expense-footer">{expense&&!deleting&&<button className="btn danger" type="button" onClick={()=>setDeleting(true)}>Delete expense</button>}
 {deleting?<><p className="notice">Delete this expense and its shares permanently?</p><button type="button" className="btn outline" onClick={()=>setDeleting(false)}>Keep expense</button><button className="btn danger" disabled={action.busy}>Confirm deletion</button></>:
 <button className="btn primary expense-save" disabled={action.busy}>{action.busy?'Saving…':'Save expense'}</button>}</div>}
 </form></Modal>;
}
