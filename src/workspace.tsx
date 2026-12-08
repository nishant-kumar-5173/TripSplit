import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {Link,NavLink,Route,Routes} from 'react-router-dom';
import {Activity,ArrowRight,BarChart3,CalendarDays,Compass,LayoutGrid,MapPin,Plus,Receipt,Route as RouteIcon,Users,Wallet,RefreshCw,Ellipsis} from 'lucide-react';
import {rpc} from './backend';
import {decimal,money,parseMoney,settle,summarize} from './finance';
import {dateTime,tripStatus,type Snapshot} from './model';
import {Avatar,Brand,Empty,ErrorNote,Loading,Modal,useAction} from './ui';
import {Itinerary} from './itinerary';
import {ExpenseEditor,Expenses} from './expenses';
import {settlementSummary} from './reporting';
const Analytics=lazy(()=>import('./analytics'));
const items=[
 {path:'',label:'Overview',icon:LayoutGrid},{path:'itinerary',label:'Itinerary',icon:RouteIcon},
 {path:'expenses',label:'Expenses',icon:Receipt},{path:'members',label:'People',icon:Users},
 {path:'analytics',label:'Analytics',icon:BarChart3},{path:'settlement',label:'Settle up',icon:Wallet}
];
type Common={data:Snapshot; user:string; refresh:()=>Promise<void>};
export function Workspace({data,user,refresh,refreshNow,stale}:Common&{refreshNow:()=>Promise<void>;stale:boolean}){
 const {trip}=data,base='/trips/'+trip.id;
 const viewer=data.members.find(m=>m.user_id===user),editable=!!viewer&&!viewer.left_at&&!trip.closed_at;
 const [adding,setAdding]=useState(false),[more,setMore]=useState(false),[notice,setNotice]=useState('');
 const manualRefresh=useAction();
 const mobileMore=useRef<HTMLButtonElement>(null);
 const mobileMorePanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   if(!more)return;
   mobileMorePanel.current?.querySelector('a')?.focus();
   const dismiss=(event:KeyboardEvent)=>{
     if(event.key==='Escape'){setMore(false);mobileMore.current?.focus()}
   };
   window.addEventListener('keydown',dismiss);
   return ()=>window.removeEventListener('keydown',dismiss);
 },[more]);
 function navItem(item:typeof items[number]){
   const Icon=item.icon;
   return <NavLink key={item.path} end={!item.path} to={base+(item.path?'/'+item.path:'')} onClick={()=>setMore(false)}><Icon size={19}/><span>{item.label}</span></NavLink>;
 }
 return <div className="shell"><a className="skip" href="#trip-content">Skip to content</a>
 <aside className="sidebar"><Brand/><Link className="back-link" to="/dashboard">‹ All trips</Link><div className="side-trip"><Compass size={19}/><strong>{trip.name}</strong></div>
 <nav aria-label="Trip navigation">{items.map(navItem)}</nav><div className="side-user"><Avatar name={viewer?.name??'Guest'}/><div><strong>{viewer?.name}</strong><small>{viewer?.role==='admin'?'Trip admin':'Trip member'}</small></div></div></aside>
 <div className="shell-main"><header className="app-header"><Link to="/dashboard">My trips</Link><span aria-hidden="true">/</span><strong>{trip.name}</strong><div className="grow"/>
 <button className="icon-btn" aria-label="Refresh trip" disabled={manualRefresh.busy} onClick={()=>void manualRefresh.run(async()=>{await refreshNow();setNotice('Trip refreshed');window.setTimeout(()=>setNotice(''),2500)})}><RefreshCw size={18}/></button>
 {editable&&<button className="btn primary desktop-add" onClick={()=>setAdding(true)}><Plus size={17}/> Add expense</button>}</header>
 <main id="trip-content" className="app-body">
 {stale&&<p className="notice" role="status">Could not refresh this trip. Showing the last loaded version.</p>}
 <ErrorNote error={manualRefresh.error}/>
 {trip.closed_at&&<p className="notice">Trip closed. The itinerary and final finances are available to review.</p>}
 {viewer?.left_at&&<p className="notice">You’ve left this trip. Your past expenses and balances remain visible.</p>}
 <div className="workspace-content">
 <Routes>
 <Route index element={<Overview data={data} user={user} refresh={refresh}/>}/>
 <Route path="itinerary" element={<Itinerary data={data} editable={editable} refresh={refresh}/>}/>
 <Route path="expenses" element={<Expenses data={data} user={user} editable={editable} refresh={refresh}/>}/>
 <Route path="members" element={<Members data={data} user={user} refresh={refresh}/>}/>
 <Route path="analytics" element={<Suspense fallback={<Loading/>}><Analytics data={data}/></Suspense>}/>
 <Route path="settlement" element={<Settlement data={data}/>}/>
 <Route path="*" element={<Empty title="Page not found"><Link to={base}>Back to overview</Link></Empty>}/>
 </Routes></div>
 </main></div>
 <div ref={mobileMorePanel} className="mobile-more" id="mobile-more" hidden={!more}><nav aria-label="More trip pages">{items.slice(3).map(navItem)}<Link to="/dashboard">All trips</Link></nav></div>
 <nav className="mobile-bar" aria-label="Mobile trip navigation">{items.slice(0,3).map(navItem)}{editable&&<button className="mobile-add" aria-label="Add expense" onClick={()=>{setMore(false);setAdding(true)}}><Plus size={21}/>Add</button>}
 <button ref={mobileMore} className="mobile-action" aria-controls="mobile-more" aria-expanded={more} onClick={()=>setMore(!more)}><Ellipsis size={21}/>More</button></nav>
 {adding&&editable&&<ExpenseEditor data={data} user={user} refresh={async()=>{await refresh();setNotice('Expense saved');window.setTimeout(()=>setNotice(''),2500)}} close={()=>setAdding(false)}/>}
 {notice&&<div className="toast" role="status">{notice}</div>}
 </div>;
}
function Overview({data,user}:Common){
 const {trip}=data,summary=summarize(data.members,data.expenses),balance=summary.people.find(p=>p.user_id===user)?.net??0;
 const base='/trips/'+trip.id;
 return <><div className="trip-banner"><div><span className="pill">{tripStatus(trip)}</span>{trip.is_demo&&<span className="trip-demo-tag">Demo trip</span>}
 <h1>{trip.name}</h1><div className="trip-meta"><span><MapPin size={16} aria-hidden="true"/>{data.stops[0]?.name} <span aria-label="to">→</span> {data.stops.at(-1)?.name}</span><span><CalendarDays size={16} aria-hidden="true"/>{trip.start_date} to {trip.end_date}</span></div>
 </div><Link to={base+'/members'} className="trip-travellers"><span className="avatar-stack">{data.members.slice(0,5).map(m=><Avatar key={m.id} name={m.name}/>)}</span><span>{data.members.length} {data.members.length===1?'traveller':'travellers'}</span></Link></div>
 <div className="metric-grid overview-metrics"><article className="card metric"><span className="metric-label"><Wallet size={17} aria-hidden="true"/> Group spend</span><strong>{money(summary.total,trip.currency)}</strong><Link to={base+'/analytics'}>View analytics <ArrowRight size={15} aria-hidden="true"/></Link></article>
 <article className={'card metric '+(balance>0?'metric-positive':balance<0?'metric-negative':'')}><span className="metric-label"><Receipt size={17} aria-hidden="true"/> {balance<0?'You owe':balance>0?'You’re owed':'Your balance'}</span><strong>{money(Math.abs(balance),trip.currency)}</strong><Link to={base+'/settlement'}>Review settlement <ArrowRight size={15} aria-hidden="true"/></Link></article>
 <article className="card metric"><span className="metric-label"><RouteIcon size={17} aria-hidden="true"/> Route stops</span><strong>{data.stops.length}</strong><Link to={base+'/itinerary'}>Open itinerary <ArrowRight size={15} aria-hidden="true"/></Link></article></div>
 {trip.description&&!trip.is_demo&&<p className="trip-description">{trip.description}</p>}
 {trip.is_demo&&<aside className="card demo-guide"><div><strong>Explore the official scenario</strong><p>Try the route, participation rules, and settlement on this demo trip.</p></div><div className="demo-links"><Link to={base+'/itinerary'}>1. Explore the route</Link><Link to={base+'/expenses'}>2. Open Dinner to inspect Neha’s eligibility</Link><Link to={base+'/settlement'}>3. Review transfers</Link></div></aside>}
 {trip.budget_minor!==null&&<section className="card budget"><div className="row between wrap"><h2>Trip budget</h2><strong>{money(summary.total,trip.currency)} of {money(trip.budget_minor,trip.currency)}</strong></div>
 <progress aria-label="Budget used" max={trip.budget_minor} value={Math.min(summary.total,trip.budget_minor)}/>
 {summary.total>=trip.budget_minor*.8&&<p role="status">{summary.total>=trip.budget_minor?'Budget reached':'More than 80% of the budget used'}</p>}</section>}
 <section className="card activity"><h2><Activity size={19}/> Trip activity</h2>{data.activity.length?<ul>{data.activity.map((a,i)=><li key={i}><strong>{a.action}</strong><span>{dateTime(a.created_at)}</span></li>)}</ul>:<p>Updates will appear as the group works on the trip.</p>}</section></>;
}
function Members({data,user,refresh}:Common){
 const {trip,members}=data,me=members.find(m=>m.user_id===user),admin=me?.role==='admin'&&!me.left_at&&!trip.closed_at;
 const activeCount=members.filter(member=>!member.left_at).length;
 const [invite,setInvite]=useState(''),[confirm,setConfirm]=useState<{command:string;target?:string;title:string}|null>(null),[status,setStatus]=useState(''),[settings,setSettings]=useState(false);
 const action=useAction();
 async function manage(command:string,target?:string){
   await action.run(async()=>{
     const code=await rpc<string|null>('manage_trip',{t:trip.id,command,target:target??null});
     if(command==='invite'){setInvite(window.location.origin+'/join/'+code);setStatus('Invitation ready. Any previous link has been revoked.')}
     if(command==='revoke'){setInvite('');setStatus('Invitations revoked.')}
     setConfirm(null);await refresh();
   });
 }
 return <><div className="page-head"><div><h1>People</h1><p>{activeCount} active {activeCount===1?'traveller':'travellers'}{activeCount!==members.length?' · '+(members.length-activeCount)+' departed':''} · Membership dates use UTC</p></div></div>
 <section className="card members"><h2>Trip members</h2>{members.map(m=><div className="member-row" key={m.id}><Avatar name={m.name}/><div className="grow"><strong>{m.name}{m.user_id===user?' · You':''}</strong><small>Joined {dateTime(m.joined_at)}{m.left_at?' · Left '+dateTime(m.left_at):''}</small></div>
 <span className={'pill '+(m.left_at?'pill-muted':'pill-active')}>{m.left_at?'Departed':m.user_id===null?'Simulated':m.role==='admin'?'Admin':'Active member'}</span>
 {admin&&m.role!=='admin'&&!m.left_at&&<button className="btn outline" onClick={()=>setConfirm({command:'depart',target:m.id,title:'Mark '+m.name+' as departed?'})}>Mark departed</button>}</div>)}</section>
 {admin&&<section className="card members"><h2>Trip management</h2>
 {!trip.is_demo&&<><p>Create a private invitation link valid for seven days. Creating a new link revokes the previous one.</p><div className="row wrap"><button className="btn primary" disabled={action.busy} onClick={()=>void manage('invite')}>Generate invitation</button>
 <button className="btn outline" onClick={()=>setConfirm({command:'revoke',title:'Revoke all invitation links?'})}>Revoke links</button></div>
 {invite&&<div className="row wrap guest"><label className="grow">Invitation link<input readOnly value={invite} onFocus={e=>e.target.select()}/></label><button className="btn outline" onClick={()=>void action.run(async()=>{await navigator.clipboard.writeText(invite);setStatus('Invitation copied.')})}>Copy</button></div>}</>}
 <p className="guest">Close the trip to keep the financial report available and prevent further changes.</p>
 <div className="row wrap"><button className="btn outline" onClick={()=>setSettings(true)}>Edit trip settings</button><button className="btn danger" onClick={()=>setConfirm({command:'close',title:'Close this trip?'})}>Close trip</button></div>
 <p role="status">{status}</p><ErrorNote error={action.error}/></section>}
 {settings&&<TripSettings trip={trip} refresh={refresh} close={()=>setSettings(false)}/>}
 {confirm&&<Modal title={confirm.title} close={()=>setConfirm(null)}><p>{confirm.command==='depart'?'Past expense shares and balances will be preserved.':confirm.command==='close'?'Closing locks the itinerary, membership and expenses.':'Existing invitation links will stop working.'}</p>
 <ErrorNote error={action.error}/><div className="row wrap"><button className="btn outline" onClick={()=>setConfirm(null)}>Cancel</button><button className="btn danger" disabled={action.busy} onClick={()=>void manage(confirm.command,confirm.target)}>Confirm</button></div></Modal>}
 </>;
}
function TripSettings({trip,refresh,close}:{trip:Snapshot['trip'];refresh:()=>Promise<void>;close:()=>void}){
 const [version]=useState(trip.settings_version),action=useAction();
 return <Modal title="Trip settings" close={close}><form className="fields" onSubmit={event=>{
   event.preventDefault();const fields=Object.fromEntries(new FormData(event.currentTarget));
   void action.run(async()=>{
     if(String(fields.end_date)<String(fields.start_date))throw new Error('End date must be on or after the start date.');
     try{await rpc('update_trip_settings',{t:trip.id,expected:version,p:{...fields,budget_minor:fields.budget?parseMoney(String(fields.budget)):null}})}
     catch(error){await refresh();throw error}
     await refresh();close();
   });
 }}>
 <label className="full">Trip name<input name="name" required maxLength={100} defaultValue={trip.name}/></label>
 <label>Start date<input name="start_date" type="date" required defaultValue={trip.start_date}/></label>
 <label>End date<input name="end_date" type="date" required defaultValue={trip.end_date}/></label>
 <label className="full">Budget ({trip.currency})<input name="budget" inputMode="decimal" defaultValue={trip.budget_minor===null?'':decimal(trip.budget_minor)}/></label>
 <label className="full">Description<textarea name="description" maxLength={1000} defaultValue={trip.description}/></label>
 <ErrorNote error={action.error}/>
 <button className="btn primary full" disabled={action.busy||trip.settings_version!==version}>Save settings</button></form></Modal>;
}
function Settlement({data}:{data:Snapshot}){
 const {people}=summarize(data.members,data.expenses),{optimal,transfers}=settle(people),currency=data.trip.currency;
 const names=new Map(people.map(p=>[p.id,p.name]));
 const [sharing,setSharing]=useState(false),[copied,setCopied]=useState(false);
 const summary=settlementSummary(data,transfers);
 async function copy(){
   setCopied(false);
   try{await navigator.clipboard.writeText(summary);setCopied(true)}catch{setSharing(true)}
 }
 return <><div className="page-head"><div><h1>Settle up</h1><p>TripSplit nets what each traveller paid against their expense shares, then matches who owes with who should receive money.</p></div>
 {transfers.length>0&&<div className="row wrap"><button className="btn outline" onClick={()=>void copy()}>Copy settlement summary</button>{copied&&<span role="status">Copied</span>}</div>}</div>
 <div className="chart-grid settlement-grid"><section className="card settlement"><div className="row between wrap"><h2>{transfers.length} suggested {transfers.length===1?'transfer':'transfers'}</h2><span className="pill">{optimal?'Minimum transfers':'Simplified transfers'}</span></div>
 {transfers.length?<ol className="transfer-list">{transfers.map(t=><li className="transfer" key={t.from+':'+t.to}><span className="transfer-party"><small>Pays</small><span>{names.get(t.from)}</span></span><ArrowRight size={17} aria-label="to"/><span className="transfer-party"><small>Receives</small><span>{names.get(t.to)}</span></span><strong>{money(t.amount,currency)}</strong></li>)}</ol>:<div className="settled-empty"><Wallet size={23} aria-hidden="true"/><p>Everyone is even. No transfers are needed.</p></div>}</section>
 <section className="card settlement"><h2>Outstanding balances</h2>{people.map(p=><div className="row between balance-row" key={p.id}><div className="row"><Avatar name={p.name}/><div><strong>{p.name}</strong><small>{p.net>0?'Receives':p.net<0?'Owes':'Even'}</small></div></div><strong>{money(Math.abs(p.net),currency)}</strong></div>)}</section></div>
 {sharing&&<Modal title="Settlement summary" close={()=>setSharing(false)}><label>Select and copy the suggested transfers<textarea readOnly value={summary} onFocus={event=>event.target.select()} rows={7}/></label></Modal>}</>;
}
