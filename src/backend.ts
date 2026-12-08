import {createClient} from '@supabase/supabase-js';
import type {DashboardItem, Snapshot} from './model';
const url=import.meta.env.VITE_SUPABASE_URL;
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase=url && key?createClient(url,key):null;
export async function rpc<T>(name:string,args?:Record<string,unknown>):Promise<T>{
 if(!supabase) throw new Error('Connect a Supabase project to use the shared workspace.');
 const {data,error}=await supabase.rpc(name,args);
 if(error) throw new Error(error.message);
 return data as T;
}
export const snapshot=(id:string)=>rpc<Snapshot|null>('trip_snapshot',{t:id});
export const dashboard=()=>rpc<DashboardItem[]>('trip_dashboard');
