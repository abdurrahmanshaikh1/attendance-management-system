"use client";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
export function AnimatedNumber({value}: {value?: number}) {
 const [shown,setShown]=useState<number>();
 useEffect(()=>{if(value===undefined)return;if (matchMedia("(prefers-reduced-motion: reduce)").matches) { const frame = requestAnimationFrame(() => setShown(value)); return () => cancelAnimationFrame(frame); }let frame=0;const start=performance.now();const tick=(now:number)=>{const t=Math.min((now-start)/650,1);setShown(Math.round(value*(1-(1-t)**3)));if(t<1)frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[value]);
 return <span aria-label={value===undefined?"Loading":String(value)}>{value===undefined?"?":shown??value}</span>;
}
export function ProgressRing({value,label="Attendance"}: {value: number;label?:string}) {
 const safe=Math.min(100,Math.max(0,value));
 return <div className="progress-ring" role="img" aria-label={label+": "+safe+"%"}><svg viewBox="0 0 120 120" aria-hidden="true"><circle className="ring-track" cx="60" cy="60" r="49"/><circle className="ring-value" cx="60" cy="60" r="49" strokeDasharray="307.88" strokeDashoffset={307.88*(1-safe/100)}/></svg><div className="ring-label">{Math.round(safe)}%<small>{label}</small></div></div>;
}
type CalendarEntry={date:string;title:string};
function dateKey(d:Date){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
export function CampusCalendar({entries=[],description="Select a date to plan your campus day."}: {entries?:CalendarEntry[];description?:string}) {
 const [month,setMonth]=useState(()=>new Date());const [selected,setSelected]=useState(()=>dateKey(new Date()));
 const year=month.getFullYear(),m=month.getMonth(),days=new Date(year,m+1,0).getDate(),offset=(new Date(year,m,1).getDay()+6)%7;
 const chosen=entries.filter(e=>e.date.slice(0,10)===selected);
 return <section className="experience-panel"><div className="panel-heading"><div><h2>Campus calendar</h2><p className="panel-subtitle">A little perspective on your day</p></div></div><div className="calendar-toolbar"><button className="icon-button" aria-label="Previous month" onClick={()=>setMonth(new Date(year,m-1,1))}><ChevronLeft size={17}/></button><strong>{month.toLocaleDateString("en-IN",{month:"long",year:"numeric"})}</strong><button className="icon-button" aria-label="Next month" onClick={()=>setMonth(new Date(year,m+1,1))}><ChevronRight size={17}/></button></div><div className="calendar-grid">{["M","T","W","T","F","S","S"].map((d,i)=><span key={i} className="calendar-weekday">{d}</span>)}{Array.from({length:offset},(_,i)=><span key={"blank-"+i}/>)}{Array.from({length:days},(_,i)=>{const d=i+1,k=dateKey(new Date(year,m,d));return <button key={k} aria-label={new Date(year,m,d).toLocaleDateString("en-IN",{dateStyle:"full"})} aria-pressed={selected===k} onClick={()=>setSelected(k)} className={"calendar-day "+(k===dateKey(new Date())?"today ":"")+(k===selected?"selected ":"")+(entries.some(e=>e.date.slice(0,10)===k)?"has-event":"")}>{d}</button>;})}</div><div className="calendar-detail" aria-live="polite">{chosen.length?chosen.map((e,i)=><p key={i}>{e.title}</p>):description}</div></section>;
}
type Entry={_id:string;date:string;status:string};
export function AttendanceInsights({history,percentage,present,total}: {history:Entry[];percentage:number;present:number;total:number}) {
 const [period,setPeriod]=useState<"day"|"week"|"month">("week");
 const grouped=new Map<string,{attended:number;total:number}>();
 for(const e of [...history].sort((a,b)=>a.date.localeCompare(b.date))){const date=new Date(e.date);if(period==="week")date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));const k=period==="month"?date.toISOString().slice(0,7):date.toISOString().slice(0,10);const item=grouped.get(k)??{attended:0,total:0};item.total++;if(e.status==="present"||e.status==="late")item.attended++;grouped.set(k,item);}
 return <section className="experience-panel"><div className="panel-heading"><div><h2>Your attendance, in focus</h2><p className="panel-subtitle">Completed lectures in the selected course</p></div></div><div className="ring-wrap"><ProgressRing value={percentage}/><div><p className="text-xl font-semibold">{present} of {total} lectures</p><p className="panel-subtitle">Present and late records count as attended.</p></div></div><div className="mt-5 filter-tabs" aria-label="Chart grouping">{(["day","week","month"] as const).map(p=><button key={p} aria-pressed={period===p} onClick={()=>setPeriod(p)}>{p==="day"?"Daily":p==="week"?"Weekly":"Monthly"}</button>)}</div>{history.length?<div className="analytics-bars" role="img" aria-label={"Attendance by "+period+"; latest eight periods"}>{[...grouped.entries()].slice(-8).map(([date,v])=><div className="analytics-column" key={date}><div className="analytics-bar" style={{height:(v.attended/v.total*100)+"%"}} title={date+": "+v.attended+"/"+v.total+" attended ("+Math.round(v.attended/v.total*100)+"%)"}/><span>{date.slice(5)}</span></div>)}</div>:<p className="empty-insight">Your chart will appear after a lecture is completed.</p>}</section>;
}
