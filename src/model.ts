export type Currency = 'INR' | 'USD' | 'EUR' | 'GBP';
export const modes = {car:'Car / cab',bus:'Bus',train:'Train',flight:'Flight',bike:'Bike',walk:'Walking'} as const;
export type Mode = keyof typeof modes;
export const categories = ['Stay','Food','Transport','Activities','Shopping','Other'] as const;
export type Category = typeof categories[number];
export interface Trip {
 id:string; owner_id:string; name:string; description:string; start_date:string; end_date:string;
 currency:Currency; budget_minor:number|null; route_version:number; settings_version:number; closed_at:string|null; is_demo:boolean;
}
export interface Member {id:string; user_id:string|null; name:string; role:'admin'|'member'; joined_at:string; left_at:string|null}
export interface Stop {
 id:string; name:string; arrival_at:string|null; departure_at:string|null; notes:string;
 latitude:number|null; longitude:number|null;
}
export interface Leg {from_stop_id:string;to_stop_id:string;mode:Mode}
export interface Share {member_id:string;amount_minor:number}
export interface Expense {
 id:string; title:string; amount_minor:number; category:Category; expense_at:string; paid_by_member_id:string;
 split_type:'equal'|'exact'; is_fixed:boolean; notes:string; created_by:string; revision:number; shares:Share[];
}
export interface Snapshot {
 trip:Trip; members:Member[]; stops:Stop[]; legs:Leg[]; expenses:Expense[];
 activity:{action:string;created_at:string}[];
}
export interface DashboardItem {trip:Trip;destination:string;member_count:number;total_minor:number;net_minor:number}
export const legKey = (from:string,to:string) => from+':'+to;
export function routeModes(stops:Stop[], previous:Record<string,Mode>) {
 return Object.fromEntries(stops.slice(1).map((stop,index)=>{
   const key=legKey(stops[index].id,stop.id);
   return [key,previous[key]??'car'];
 }));
}
export function tripStatus(trip:Trip, day=new Date().toISOString().slice(0,10)) {
 if(trip.closed_at || trip.end_date<day) return 'Completed';
 return trip.start_date>day?'Upcoming':'Ongoing';
}
export const utcInput = (value:string|null) => value ? new Date(value).toISOString().slice(0,23) : '';
export const utcValue = (value:string) => value ? new Date(value+'Z').toISOString() : null;
export const dateTime = (value:string) => new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(value))+' UTC';
