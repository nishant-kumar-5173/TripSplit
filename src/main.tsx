import React,{createContext,useContext,useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter,Link,Navigate,Route,Routes,useLocation,useNavigate,useParams} from 'react-router-dom';
import {QueryClient,QueryClientProvider,useQuery,useQueryClient} from '@tanstack/react-query';
import type {Session} from '@supabase/supabase-js';
import {useForm} from 'react-hook-form';
import {z} from 'zod';
import {zodResolver} from '@hookform/resolvers/zod';
import {ArrowRight,Route as RouteIcon,TrainFront,CarFront,Bus,Wallet,Users,Split,MapPin,CalendarDays} from 'lucide-react';
import {dashboard,rpc,snapshot,supabase} from './backend';
import {money,parseMoney} from './finance';
import {tripStatus} from './model';
import {Brand,Empty,ErrorNote,Loading,Modal,useAction} from './ui';
import {Workspace} from './workspace';
import './styles.css';
import './experience.css';

const queryClient=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:true}}});
const Auth=createContext<Session|null|undefined>(undefined);
function App(){
 const [session,setSession]=useState<Session|null|undefined>(supabase?undefined:null);
 useEffect(()=>{
   if(!supabase)return;
   let active=true;
   supabase.auth.getSession().then(({data})=>{if(active)setSession(data.session)});
   const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{
     setSession(next);
     if(event==='SIGNED_OUT')queryClient.clear();
   });
   return ()=>{active=false;subscription.unsubscribe()};
 },[]);
 return <Auth.Provider value={session}><Routes>
   <Route path="/" element={<Landing/>}/><Route path="/login" element={<Login/>}/>
   <Route path="/demo" element={<Demo/>}/><Route path="/join/:code" element={<Protected><Join/></Protected>}/>
   <Route path="/dashboard" element={<Protected><Dashboard/></Protected>}/>
   <Route path="/trips/new" element={<Protected><NewTrip/></Protected>}/>
   <Route path="/trips/:id/*" element={<Protected><TripPage/></Protected>}/>
   <Route path="*" element={<Frame><Empty title="Page not found"><Link to="/">Return to TripSplit</Link></Empty></Frame>}/>
 </Routes></Auth.Provider>;
}
function Frame({children}:{children:React.ReactNode}){
 const session=useContext(Auth);
 return <><a className="skip" href="#content">Skip to content</a><header className="public-header"><Brand/><Link className="btn outline" to={session?'/dashboard':'/login'}>{session?'My trips':'Sign in'}</Link></header><main id="content" className="frame">{children}</main></>;
}
function Landing(){
 return <Frame><section className="hero">
   <div className="hero-copy"><p className="eyebrow"><RouteIcon size={15}/> Group travel, planned and shared</p><h1>Travel together.<br/><em>Spend fairly.</em></h1><p>Plan the route with your group. Share expenses with the people who took part. Know who owes what before you get home.</p>
   <div className="row wrap hero-actions"><Link className="btn primary" to="/trips/new">Create your trip <ArrowRight size={17}/></Link><Link className="btn outline" to="/demo">Try live demo</Link></div></div>
   <section className="preview" aria-label="Rajasthan demo preview">
    <div className="preview-head"><div><span className="eyebrow">Rajasthan demo preview</span><h2>Rajasthan Trip</h2><p><CalendarDays size={15}/> 6 days <span aria-hidden="true">·</span> <Users size={15}/> 4 travellers</p></div><MapPin className="preview-pin" aria-hidden="true"/></div>
    <div className="preview-body">
     <ol className="preview-route">
      {[
        {Icon:TrainFront,name:'Delhi',detail:'Train to Jaipur'},
        {Icon:CarFront,name:'Jaipur',detail:'Cab to Ajmer'},
        {Icon:CarFront,name:'Ajmer',detail:'Cab to Pushkar'},
        {Icon:Bus,name:'Pushkar',detail:'Bus to Udaipur'},
        {Icon:MapPin,name:'Udaipur',detail:'Destination'},
      ].map(({Icon,name,detail})=><li className="preview-stop" key={name}><span><Icon size={17} aria-hidden="true"/></span><div><strong>{name}</strong><small>{detail}</small></div></li>)}
     </ol>
     <div className="preview-money"><Wallet size={19} aria-hidden="true"/><small>Group spend</small><strong>₹12,600</strong><div className="preview-bars" aria-hidden="true"><i/><i/><i/></div><small>3 recorded expenses</small><Link to="/demo" className="preview-link">Explore the demo <ArrowRight size={15} aria-hidden="true"/></Link></div>
    </div>
   </section>
 </section><section className="feature-strip" aria-label="How TripSplit works">
  <article><RouteIcon/><h3>Plan every stop</h3><p>Build a shared itinerary and choose transport for each leg.</p></article>
  <article><Users/><h3>Split with the right people</h3><p>Membership dates help keep late joiners out of earlier bills.</p></article>
  <article><Split/><h3>Settle with fewer transfers</h3><p>See who pays whom and bring every balance back to zero.</p></article>
 </section></Frame>
}
function Protected({children}:{children:React.ReactNode}){
 const session=useContext(Auth),location=useLocation();
 if(session===undefined)return <Frame><Loading/></Frame>;
 if(!session)return <Navigate replace to={'/login?next='+encodeURIComponent(location.pathname)}/>;
 return children;
}
function Login(){
 const session=useContext(Auth),location=useLocation(),action=useAction(),[sent,setSent]=useState(false);
 const backend=supabase;
 const candidate=new URLSearchParams(location.search).get('next')??'/dashboard';
 const next=/^\/(?:dashboard|demo|join\/[^/]+|trips\/[^/]+(?:\/[^/]+)?)$/.test(candidate)?candidate:'/dashboard';
 if(session)return <Navigate replace to={next}/>;
 return <Frame><section className="card narrow"><p className="eyebrow">YOUR TRIP WORKSPACE</p><h1>Welcome to TripSplit</h1>
  {!backend?<p className="notice">This deployment needs Supabase configuration before it can create or join trips.</p>:<>
  <p>Sign in with a magic link to return to your trips across devices.</p>
  <form className="stack" onSubmit={event=>{event.preventDefault();const email=String(new FormData(event.currentTarget).get('email'));void action.run(async()=>{
    const {error}=await backend.auth.signInWithOtp({email,options:{emailRedirectTo:window.location.origin+'/login?next='+encodeURIComponent(next)}});
    if(error)throw error;setSent(true);
  })}}><label>Email<input type="email" name="email" required autoComplete="email"/></label><button className="btn primary" disabled={action.busy}>Send magic link</button></form>
  {sent && <p role="status" className="notice">Check your inbox for the sign-in link.</p>}
  <button className="btn outline guest" disabled={action.busy} onClick={()=>void action.run(async()=>{const {error}=await backend.auth.signInAnonymously();if(error)throw error})}>Continue as guest</button>
  <p className="muted">Guest trips are tied to this browser session. Keep this browser’s site data to return to them.</p></>}
  <ErrorNote error={action.error}/>
 </section></Frame>;
}
function Demo(){
 const session=useContext(Auth),nav=useNavigate(),action=useAction();
 async function start(){
   if(!supabase)throw new Error('Connect Supabase and enable anonymous sign-ins to launch the demo.');
   if(!session){const {error}=await supabase.auth.signInAnonymously();if(error)throw error}
   const id=await rpc<string>('create_demo');nav('/trips/'+id);
 }
 return <Frame><section className="card narrow"><p className="eyebrow">GUIDED DEMO</p><h1>Six days in Rajasthan</h1><p>Open your own persisted copy of the official scenario. The four demo travellers are simulated, and changes stay in your copy.</p>
 <ol className="demo-steps"><li>Explore five stops and their transport legs.</li><li>Open Dinner to see why Neha was excluded.</li><li>Review the current spending and suggested transfers.</li></ol>
 <button className="btn primary" disabled={action.busy||session===undefined} onClick={()=>void action.run(start)}>{action.busy?'Creating your demo…':'Open Rajasthan demo'}</button><ErrorNote error={action.error}/></section></Frame>;
}
function Dashboard(){
 const session=useContext(Auth),action=useAction(),query=useQuery({queryKey:['dashboard',session?.user.id],queryFn:dashboard,refetchInterval:15000});
 const [confirmSignOut,setConfirmSignOut]=useState(false);
 const signOut=()=>void action.run(async()=>{
  const result=await supabase?.auth.signOut({scope:'local'});
  if(result?.error)throw result.error;
 });
 return <Frame><div className="page-head"><div><p className="eyebrow">EXPLORER WORKSPACE</p><h1>My trips</h1></div><div className="row wrap"><button className="btn outline" onClick={()=>void query.refetch()}>Refresh</button><Link className="btn primary" to="/trips/new">New trip</Link></div></div>
 <ErrorNote error={query.error}/>{query.isPending?<Loading/>:query.data?.length?<div className="trip-grid">{query.data.map(({trip,destination,member_count,total_minor,net_minor})=><Link key={trip.id} to={'/trips/'+trip.id} className="card trip-card">
   <div className="cover"><MapPin size={18} aria-hidden="true"/><span>{destination}</span><small className="pill">{tripStatus(trip)}</small></div><h2>{trip.name}</h2><p>{trip.start_date} to {trip.end_date} · {member_count} travellers</p>
   <div className="trip-card-totals"><span><small>Group spend</small><strong>{money(total_minor,trip.currency)}</strong></span><span className={net_minor>0?'positive':net_minor<0?'negative':''}><small>{net_minor<0?'You owe':net_minor>0?'Due back':'Your balance'}</small><strong>{money(Math.abs(net_minor),trip.currency)}</strong></span><ArrowRight size={17} aria-hidden="true"/></div>
 </Link>)}</div>:!query.error&&<Empty title="Your next adventure starts here">Create a trip or open an invitation from a trip admin.</Empty>}
 {!confirmSignOut&&<ErrorNote error={action.error}/>}
 <button className="btn ghost guest" disabled={action.busy} onClick={()=>session?.user.is_anonymous?setConfirmSignOut(true):signOut()}>Sign out</button>
 {confirmSignOut&&<Modal title="Sign out of this guest session?" close={()=>setConfirmSignOut(false)}>
  <p>Signing out removes this browser’s access to trips tied to this guest account.</p>
  <ErrorNote error={action.error}/>
  <div className="row wrap"><button className="btn outline" onClick={()=>setConfirmSignOut(false)}>Stay signed in</button>
  <button className="btn danger" disabled={action.busy} onClick={signOut}>Confirm sign out</button></div>
 </Modal>}</Frame>;
}
const tripForm=z.object({name:z.string().trim().min(1).max(100),origin:z.string().trim().min(1).max(120),destination:z.string().trim().min(1).max(120),display_name:z.string().trim().min(1).max(80),start_date:z.string().date(),end_date:z.string().date(),currency:z.enum(['INR','USD','EUR','GBP']),budget:z.string(),description:z.string().max(1000)}).refine(p=>p.end_date>=p.start_date,{path:['end_date'],message:'End date must be on or after the start date.'});
function NewTrip(){
 const nav=useNavigate(),action=useAction();
 const {register,handleSubmit,formState:{errors}}=useForm<z.infer<typeof tripForm>>({resolver:zodResolver(tripForm),defaultValues:{currency:'INR',budget:'',description:''}});
 return <Frame><section className="card narrow"><h1>Plan a new trip</h1><form className="fields" onSubmit={handleSubmit(p=>action.run(async()=>{
   const id=await rpc<string>('create_trip',{p:{...p,budget_minor:p.budget?parseMoney(p.budget):null}});nav('/trips/'+id);
 }))}>
   <label>Trip name<input required maxLength={100} {...register('name')}/></label><label>Your display name<input required maxLength={80} {...register('display_name')}/></label>
   <label>Origin<input required maxLength={120} {...register('origin')}/></label><label>Final destination<input required maxLength={120} {...register('destination')}/></label>
   <label>Start date<input type="date" required {...register('start_date')}/></label><label>End date<input type="date" required {...register('end_date')}/></label>
   <label>Currency<select {...register('currency')}>{['INR','USD','EUR','GBP'].map(c=><option key={c}>{c}</option>)}</select></label>
   <label>Budget (optional)<input inputMode="decimal" {...register('budget')}/></label><label className="full">Description<textarea {...register('description')}/></label>
   {Object.entries(errors).map(([key,value])=><ErrorNote key={key} error={value.message}/>)}<ErrorNote error={action.error}/>
   <button className="btn primary full" disabled={action.busy}>Create trip</button>
 </form></section></Frame>;
}
function Join(){
 const {code}=useParams(),nav=useNavigate(),action=useAction();
 return <Frame><section className="card narrow"><h1>Join a trip</h1><p>Your joining time determines which expenses include you by default.</p>
 <form className="stack" onSubmit={e=>{e.preventDefault();const display_name=new FormData(e.currentTarget).get('name');void action.run(async()=>{
   const id=await rpc<string>('join_trip',{code,display_name});nav('/trips/'+id);
 })}}><label>Your display name<input name="name" required maxLength={80}/></label><button className="btn primary" disabled={action.busy}>Join trip</button></form><ErrorNote error={action.error}/></section></Frame>;
}
function TripPage(){
 const {id}=useParams(),session=useContext(Auth),client=useQueryClient();
 const [connectedTrip,setConnectedTrip]=useState<string>();
 const queryKey=['trip',id,session?.user.id];
 const trip=useQuery({queryKey,queryFn:()=>snapshot(id!),refetchInterval:id===connectedTrip?60000:12000});
 useEffect(()=>{
   if(!supabase||!id)return;
   const backend=supabase;
   const refreshTrip=()=>void client.invalidateQueries({queryKey:['trip',id]});
   let active=true;
   const channel=backend.channel('trip-'+id)
     .on('postgres_changes',{event:'INSERT',schema:'public',table:'activity_logs',filter:'trip_id=eq.'+id},refreshTrip)
     .subscribe(status=>{
       if(!active)return;
       if(status==='SUBSCRIBED'){setConnectedTrip(id);refreshTrip()}
       else setConnectedTrip(current=>current===id?undefined:current);
     });
   return ()=>{active=false;void backend.removeChannel(channel)};
 },[client,id]);
 if(trip.isPending)return <Frame><Loading/></Frame>;
 if(trip.error&&!trip.data)return <Frame><ErrorNote error={trip.error}/><button className="btn outline" onClick={()=>void trip.refetch()}>Retry</button></Frame>;
 if(!trip.data)return <Frame><Empty title="Trip unavailable"><Link to="/dashboard">Back to my trips</Link></Empty></Frame>;
 return <Workspace key={id} data={trip.data} user={session!.user.id} stale={!!trip.error}
  refreshNow={async()=>{await trip.refetch({throwOnError:true})}}
  refresh={async()=>{await Promise.all([trip.refetch(),client.invalidateQueries({queryKey:['dashboard']})])}}/>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={queryClient}><BrowserRouter><App/></BrowserRouter></QueryClientProvider>);
