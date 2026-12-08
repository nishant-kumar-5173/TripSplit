import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {X,Compass} from 'lucide-react';
import {Link} from 'react-router-dom';
export function Brand(){return <Link className="brand" to="/"><span><Compass size={21}/></span>TripSplit</Link>}
export function ErrorNote({error}:{error:unknown}) {
 if(!error)return null;
 const message=error instanceof Error&&'status' in error&&error.status===429
   ?'Too many requests. Wait a little before trying again.'
   :error instanceof Error?error.message:String(error);
 return <p role="alert" className="notice error">{message}</p>;
}
export function Empty({title,children}:{title:string;children:ReactNode}){
 return <section className="card empty"><span className="empty-icon"><Compass aria-hidden="true"/></span><h3>{title}</h3><div>{children}</div></section>;
}
export function Loading(){return <div role="status" aria-label="Loading" className="loading"><span className="skeleton-title"/><div className="skeleton-metrics"><i/><i/><i/></div><span className="skeleton-sheet"/></div>}
export function Modal({title,close,children,className}:{title:string;close:()=>void;children:ReactNode;className?:string}){
 const ref=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 useEffect(()=>{
   const dialog=ref.current;
   const trigger=document.activeElement;
   dialog?.showModal();
   return ()=>{
     dialog?.close();
     if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus();
   };
 },[]);
 return <dialog ref={ref} className={className} onCancel={event=>{event.preventDefault();close()}} aria-labelledby={titleId}>
   <header className="dialog-title row between"><h2 id={titleId}>{title}</h2><button type="button" className="icon-btn" onClick={close} aria-label="Close dialog"><X/></button></header>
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
 const initials=name.trim().split(/\s+/).slice(0,2).map(part=>Array.from(part)[0]).join('').toLocaleUpperCase();
 const tone=Array.from(name).reduce((sum,char)=>sum+(char.codePointAt(0)??0),0)%4;
 return <span className={'avatar avatar-tone-'+tone} aria-hidden="true">{initials}</span>;
}
