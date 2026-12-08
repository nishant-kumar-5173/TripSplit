import {Bar,BarChart,CartesianGrid,Cell,Legend,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {money,summarize} from './finance';
import type {Snapshot} from './model';
import {Empty} from './ui';
import {downloadExpenseCsv} from './reporting';
const palette:Record<string,string>={Stay:'#245a49',Food:'#bf7549',Transport:'#6e80a7',Activities:'#82709b',Shopping:'#547d7b',Other:'#83796b'};
const dateFormat=new Intl.DateTimeFormat('en-GB',{month:'short',day:'numeric',timeZone:'UTC'});
const dateLabel=(value:string)=>dateFormat.format(new Date(value+'T00:00:00Z'));
export default function Analytics({data}:{data:Snapshot}){
 const {people,total,categories,days}=summarize(data.members,data.expenses),currency=data.trip.currency;
 const display=(n:number)=>money(n,currency);
 const tick=new Intl.NumberFormat('en-IN',{style:'currency',currency,notation:'compact',maximumFractionDigits:1});
 const chartAmount=(n:number)=>tick.format(n/100);
 const categoryData=Object.entries(categories).sort((a,b)=>b[1]-a[1]).map(([name,value])=>({name,value}));
 const dayData=Object.entries(days).sort(([a],[b])=>a.localeCompare(b)).map(([day,value])=>({day,value}));
 return <><div className="page-head"><div><h1>Analytics</h1><p>What the group spent, who paid, and who shared each cost.</p></div>
 <div className="row wrap">{data.expenses.length>0&&<button className="btn outline" onClick={()=>downloadExpenseCsv(data)}>Download expense CSV</button>}
 <button className="btn outline" onClick={()=>window.print()}>Print report</button></div></div>
 <section className="metric-grid"><article className="card metric"><small>Total trip cost</small><strong>{display(total)}</strong></article>
 <article className="card metric"><small>Expenses</small><strong>{data.expenses.length}</strong></article>
 {data.trip.budget_minor!==null&&<article className="card metric"><small>{total>data.trip.budget_minor?'Over budget':'Budget remaining'}</small><strong>{display(Math.abs(data.trip.budget_minor-total))}</strong></article>}</section>
 {!data.expenses.length?<Empty title="Spending insights will appear here">Record an expense to see your spending breakdown.</Empty>:<div className="chart-grid">
 <section className="card chart"><h2>Spend by category</h2><div aria-hidden="true" className="chart-area chart-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={61} outerRadius={83} isAnimationActive={false}>{categoryData.map(c=><Cell key={c.name} fill={palette[c.name]??palette.Other}/>)}</Pie><Tooltip formatter={display}/></PieChart></ResponsiveContainer><div className="donut-caption"><small>Total spend</small><strong>{chartAmount(total)}</strong></div></div>
 <ul className="chart-values">{categoryData.map(({name,value})=><li key={name}><i style={{background:palette[name]??palette.Other}}/>{name}<small>{Math.round(value/total*100)}%</small><strong>{display(value)}</strong></li>)}</ul></section>
 <section className="card chart"><h2>Daily spending (UTC)</h2><div aria-hidden="true" className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={dayData}><CartesianGrid vertical={false} stroke="#e2e8e2"/><XAxis dataKey="day" tickFormatter={dateLabel} axisLine={false} tickLine={false}/><YAxis tickFormatter={chartAmount} width={62} axisLine={false} tickLine={false}/><Tooltip formatter={display} labelFormatter={dateLabel}/><Bar dataKey="value" name="Spending" fill="#245a49" radius={[5,5,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>
 <ul className="chart-values">{dayData.map(({day,value})=><li key={day}><time dateTime={day}>{dateLabel(day)}</time><strong>{display(value)}</strong></li>)}</ul></section>
 <section className="card chart full"><h2>Paid versus consumed</h2><div className="chart-area" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><BarChart data={people}><CartesianGrid vertical={false} stroke="#e2e8e2"/><XAxis dataKey="name" axisLine={false} tickLine={false}/><YAxis tickFormatter={chartAmount} width={62} axisLine={false} tickLine={false}/><Tooltip formatter={display}/><Legend/><Bar dataKey="paid" name="Paid" fill="#245a49" radius={[4,4,0,0]} isAnimationActive={false}/><Bar dataKey="consumed" name="Consumed" fill="#bf7549" radius={[4,4,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>
 <div className="table-wrap" role="region" aria-label="Paid and consumed by traveller" tabIndex={0}><table><thead><tr><th scope="col">Traveller</th><th scope="col">Paid</th><th scope="col">Consumed</th><th scope="col">Net</th></tr></thead><tbody>{people.map(p=><tr key={p.id}><th scope="row">{p.name}</th><td>{display(p.paid)}</td><td>{display(p.consumed)}</td><td className={p.net>0?'positive':p.net<0?'negative':''}>{display(p.net)}</td></tr>)}</tbody></table></div></section>
 </div>}</>;
}
