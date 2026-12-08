import {lazy,Suspense,useState} from 'react';
import {ArrowDown,ArrowUp,Bike,Bus,CarFront,Footprints,Plane,TrainFront,GripVertical,Plus} from 'lucide-react';
import {DndContext,PointerSensor,useSensor,useSensors,closestCenter} from '@dnd-kit/core';
import {SortableContext,useSortable,verticalListSortingStrategy,arrayMove} from '@dnd-kit/sortable';
import {rpc} from './backend';
import {dateTime,legKey,modes,routeModes,utcInput,utcValue,type Mode,type Snapshot,type Stop} from './model';
import {ErrorNote,Loading,Modal,useAction} from './ui';
const RouteMap=lazy(()=>import('./route-map'));
const icons={car:CarFront,bus:Bus,train:TrainFront,flight:Plane,bike:Bike,walk:Footprints};
const blank=():Stop=>({id:crypto.randomUUID(),name:'',arrival_at:null,departure_at:null,notes:'',latitude:null,longitude:null});
function SortableStop({id,children}:{id:string;children:React.ReactNode}){
 const {attributes,listeners,setNodeRef,transform,transition}=useSortable({id});
 return <div className="edit-stop" ref={setNodeRef} style={{transform:transform?'translate3d('+transform.x+'px,'+transform.y+'px,0)':undefined,transition}}>
   <button type="button" className="icon-btn drag" {...attributes} {...listeners} aria-label="Drag stop"><GripVertical size={18}/></button>{children}</div>;
}
export function Itinerary({data,editable,refresh}:{data:Snapshot;editable:boolean;refresh:()=>Promise<void>}){
 const [editing,setEditing]=useState(false),[showMap,setShowMap]=useState(false);
 const legs=Object.fromEntries(data.legs.map(l=>[legKey(l.from_stop_id,l.to_stop_id),l.mode]));
 return <><div className="page-head"><div><h1>Itinerary</h1><p>{data.stops.length} stops · {data.legs.length} travel legs</p></div><div className="row wrap">
 {data.stops.some(s=>s.latitude!==null)&&<button className="btn outline" onClick={()=>setShowMap(!showMap)}>{showMap?'Hide map':'Show map'}</button>}
 {editable&&<button className="btn primary" onClick={()=>setEditing(true)}>Edit route</button>}</div></div>
 {showMap&&<Suspense fallback={<Loading/>}><RouteMap stops={data.stops}/></Suspense>}
 <section className="card timeline"><header className="timeline-head"><h2>Route overview</h2><span>{data.stops[0]?.name} <span aria-label="to">→</span> {data.stops.at(-1)?.name}</span></header><ol className="stop-list">{data.stops.map((s,i)=>{
   const next=data.stops[i+1],mode=next?legs[legKey(s.id,next.id)]:null,Icon=mode?icons[mode]:null;
   const minutes=s.arrival_at&&s.departure_at?Math.round((Date.parse(s.departure_at)-Date.parse(s.arrival_at))/60000):null;
   return <li className="stop-item" key={s.id}><div className="stop-row"><span className="stop-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span><div className="stop-details">
     <small className="eyebrow">{i===0?'ORIGIN':i===data.stops.length-1?'FINAL DESTINATION':'STOPOVER'}</small><h2>{s.name}</h2>
     <p>{s.arrival_at?'Arrive '+dateTime(s.arrival_at):''}{s.departure_at?<><br/>Depart {dateTime(s.departure_at)}</>:null}{minutes!==null?<><br/>Stay: {Math.floor(minutes/60)}h {minutes%60}m</>:null}</p>
     {s.notes&&<p>{s.notes}</p>}</div></div>
     {mode&&Icon&&<div className={'leg mode-'+mode}><span className="leg-icon"><Icon size={18} aria-hidden="true"/></span><strong>{modes[mode]}</strong><span>to {next?.name}</span></div>}</li>;
 })}</ol></section>{editing&&editable&&<RouteEditor data={data} refresh={refresh} close={()=>setEditing(false)}/>}</>;
}
function RouteEditor({data,close,refresh}:{data:Snapshot;close:()=>void;refresh:()=>Promise<void>}){
 const [stops,setStops]=useState(data.stops),[version]=useState(data.trip.route_version);
 const [legs,setLegs]=useState<Record<string,Mode>>(()=>Object.fromEntries(data.legs.map(l=>[legKey(l.from_stop_id,l.to_stop_id),l.mode])));
 const action=useAction(),sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}));
 function reorder(from:number,to:number){if(to>=0&&to<stops.length){const next=arrayMove(stops,from,to);setStops(next);setLegs(routeModes(next,legs))}}
 function change(next:Stop[]){setStops(next);setLegs(routeModes(next,legs))}
 function update(index:number,patch:Partial<Stop>){setStops(stops.map((stop,i)=>i===index?{...stop,...patch}:stop))}
 function insert(index:number){change([...stops.slice(0,index),blank(),...stops.slice(index)])}
 return <Modal title="Edit route" close={close}><p className="muted">Times are UTC. New legs default to car / cab.</p>
 <form className="stack" onSubmit={event=>{event.preventDefault();void action.run(async()=>{
   try{await rpc('save_route',{t:data.trip.id,expected:version,p:stops,modes:legs})}catch(error){await refresh();throw error}
   await refresh();close();
 })}}>
 <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={({active,over})=>{if(over&&active.id!==over.id)reorder(stops.findIndex(s=>s.id===active.id),stops.findIndex(s=>s.id===over.id))}}>
 <SortableContext items={stops.map(s=>s.id)} strategy={verticalListSortingStrategy}>{stops.map((s,i)=>{
   const next=stops[i+1],key=next?legKey(s.id,next.id):'';
   return <div key={s.id}><SortableStop id={s.id}><div className="fields grow">
    <label className="full">Stop {i+1}<input required maxLength={120} value={s.name} onChange={e=>update(i,{name:e.target.value})}/></label>
    <label>Arrival (UTC)<input type="datetime-local" step="0.001" value={utcInput(s.arrival_at)} onChange={e=>update(i,{arrival_at:utcValue(e.target.value)})}/></label>
    <label>Departure (UTC)<input type="datetime-local" step="0.001" value={utcInput(s.departure_at)} onChange={e=>update(i,{departure_at:utcValue(e.target.value)})}/></label>
    <label>Latitude<input type="number" min="-90" max="90" step="any" value={s.latitude??''} onChange={e=>update(i,{latitude:e.target.value?e.target.valueAsNumber:null})}/></label>
    <label>Longitude<input type="number" min="-180" max="180" step="any" value={s.longitude??''} onChange={e=>update(i,{longitude:e.target.value?e.target.valueAsNumber:null})}/></label>
    <label className="full">Notes<textarea maxLength={1000} value={s.notes} onChange={e=>update(i,{notes:e.target.value})}/></label>
    <div className="row wrap full"><button type="button" className="icon-btn" aria-label={'Move stop '+(i+1)+' up'} disabled={!i} onClick={()=>reorder(i,i-1)}><ArrowUp size={18}/></button>
    <button type="button" className="icon-btn" aria-label={'Move stop '+(i+1)+' down'} disabled={i===stops.length-1} onClick={()=>reorder(i,i+1)}><ArrowDown size={18}/></button>
    <button type="button" className="btn ghost" disabled={stops.length<=2} onClick={()=>change(stops.filter(x=>x.id!==s.id))}>Remove stop</button></div>
   </div></SortableStop>
   {next&&<div className="leg-edit"><label>Transport to {next.name||'next stop'}<select value={legs[key]??'car'} onChange={e=>setLegs({...legs,[key]:e.target.value as Mode})}>{Object.entries(modes).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <button type="button" className="btn ghost" onClick={()=>insert(i+1)}><Plus size={16}/> Insert stop</button></div>}</div>;
 })}</SortableContext></DndContext>
 <button type="button" className="btn outline" onClick={()=>insert(stops.length)}><Plus size={16}/> Add stop</button>
 <ErrorNote error={action.error}/>{data.trip.route_version!==version&&<p role="alert" className="notice">The route changed. Close this editor and reopen it to start from the latest route.</p>}
 <button className="btn primary" disabled={action.busy||data.trip.route_version!==version}>Save route</button></form></Modal>;
}
