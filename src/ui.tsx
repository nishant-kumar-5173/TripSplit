import {useEffect,useRef,useState,type ReactNode} from 'react';
import {X,Compass} from 'lucide-react';
import {Link} from 'react-router-dom';
export function Brand(){return <Link className="brand" to="/"><span><Compass size={21}/></span>TripSplit</Link>}
export function ErrorNote({error}:{error:unknown}) {
 return error?<p role="alert" className="notice error">{error instanceof Error?error.message:String(error)}</p>:null;
}
export function Empty({title,children}:{title:string;children:ReactNode}){
 return <section className="card empty"><Compass/><h3>{title}</h3><div>{children}</div></section>;
}
export function Loading(){return <div role="status" aria-label="Loading" className="loading"><i/><i/><i/></div>}
export function Modal({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} onCancel={event=>{event.preventDefault();close()}} aria-labelledby="dialog-title">
   <header className="row between"><h2 id="dialog-title">{title}</h2><button type="button" className="icon-btn" onClick={close} aria-label="Close dialog"><X/></button></header>
   {children}
 </dialog>;
}
export function useAction(){
 const [busy,setBusy]=useState(false),[error,setError]=useState<unknown>(null);
 const inFlight=useRef(false);
 async function run(action:()=>Promise<void>){
   if(inFlight.current)return;
   inFlight.current=true;setBusy(true);setError(null);
   try{await action()}catch(e){setError(e)}finally{inFlight.current=false;setBusy(false)}
 }
 return {busy,error,run};
}
export function Avatar({name}:{name:string}){
 return <span className="avatar" aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase()}</span>;
}
