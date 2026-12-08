import {Bar,BarChart,CartesianGrid,Cell,Legend,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {money,summarize} from './finance';
import type {Snapshot} from './model';
import {Empty} from './ui';
import {downloadExpenseCsv} from './reporting';
const palette=['#08765b','#ce7b13','#466eb1','#8c60a5','#4f8d81','#7a6a50'];
export default function Analytics({data}:{data:Snapshot}){
 const {people,total,categories,days}=summarize(data.members,data.expenses),currency=data.trip.currency;
 const display=(n:number)=>money(n,currency);
 const categoryData=Object.entries(categories).map(([name,value])=>({name,value}));
 const dayData=Object.entries(days).sort(([a],[b])=>a.localeCompare(b)).map(([day,value])=>({day,value}));
 return <><div className="page-head"><div><h1>Analytics</h1><p>What the group spent, who paid, and who shared each cost.</p></div>
 <div className="row wrap">{data.expenses.length>0&&<button className="btn outline" onClick={()=>downloadExpenseCsv(data)}>Download expense CSV</button>}
 <button className="btn outline" onClick={()=>window.print()}>Print report</button></div></div>
 <section className="metric-grid"><article className="card metric"><small>Total trip cost</small><strong>{display(total)}</strong></article>
 <article className="card metric"><small>Expenses</small><strong>{data.expenses.length}</strong></article>
 {data.trip.budget_minor!==null&&<article className="card metric"><small>{total>data.trip.budget_minor?'Over budget':'Budget remaining'}</small><strong>{display(Math.abs(data.trip.budget_minor-total))}</strong></article>}</section>
 {!data.expenses.length?<Empty title="Spending insights will appear here">Record an expense to see your spending breakdown.</Empty>:<div className="chart-grid">
 <section className="card chart"><h2>Spend by category</h2><div aria-hidden="true" className="chart-area"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={categoryData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={84} isAnimationActive={false}>{categoryData.map((c,i)=><Cell key={c.name} fill={palette[i%palette.length]}/>)}</Pie><Tooltip formatter={display}/></PieChart></ResponsiveContainer></div>
 <ul className="chart-values">{categoryData.map(({name,value},i)=><li key={name}><i style={{background:palette[i%palette.length]}}/>{name}<strong>{display(value)}</strong></li>)}</ul></section>
 <section className="card chart"><h2>Daily spending (UTC)</h2><div aria-hidden="true" className="chart-area"><ResponsiveContainer width="100%" height="100%"><BarChart data={dayData}><CartesianGrid vertical={false} stroke="#dce8e2"/><XAxis dataKey="day" tickFormatter={day=>day.slice(5)}/><YAxis tickFormatter={n=>String(n/100)}/><Tooltip formatter={display}/><Bar dataKey="value" name="Spending" fill="#08765b" radius={[5,5,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>
 <ul className="chart-values">{dayData.map(({day,value})=><li key={day}>{day}<strong>{display(value)}</strong></li>)}</ul></section>
 <section className="card chart full"><h2>Paid versus consumed</h2><div className="chart-area" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><BarChart data={people}><XAxis dataKey="name"/><YAxis tickFormatter={n=>String(n/100)}/><Tooltip formatter={display}/><Legend/><Bar dataKey="paid" fill="#08765b" isAnimationActive={false}/><Bar dataKey="consumed" fill="#ce7b13" isAnimationActive={false}/></BarChart></ResponsiveContainer></div>
 <div className="table-wrap"><table><thead><tr><th scope="col">Traveller</th><th scope="col">Paid</th><th scope="col">Consumed</th><th scope="col">Net</th></tr></thead><tbody>{people.map(p=><tr key={p.id}><th scope="row">{p.name}</th><td>{display(p.paid)}</td><td>{display(p.consumed)}</td><td>{display(p.net)}</td></tr>)}</tbody></table></div></section>
 </div>}</>;
}
