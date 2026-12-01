"use client";
import DashboardAnalytics from "@/components/experience/DashboardAnalytics";
import Link from "next/link";
import {useQuery} from "@tanstack/react-query";
import {BookOpen,GraduationCap,Users,School,CalendarDays,ChartNoAxesCombined,Layers} from "lucide-react";
import api from "@/config/axios";
import OrbitalScene from "@/components/experience/OrbitalScene";
import {AnimatedNumber,CampusCalendar} from "@/components/experience/Insights";
type Summary={classes:number;courses:number;teachers:number;students:number};
const areas=[{value:"classes",label:"Classes",href:"/manager/classes",icon:School},{value:"courses",label:"Courses",href:"/manager/courses",icon:BookOpen},{value:"teachers",label:"Teachers",href:"/manager/user",icon:Users},{value:"students",label:"Students",href:"/manager/user",icon:GraduationCap}] as const;
export default function ManagerDashboard(){
 const summary=useQuery({queryKey:["manager-summary"],queryFn:async()=>(await api.get<{data:Summary}>("/api/auth/manager-summary")).data.data});
 return <section className="mx-auto max-w-6xl space-y-6"><div className="hero-panel"><div className="hero-copy"><p className="eyebrow">CAMPUS COMMAND CENTER</p><h1>Campus overview</h1><p>Bring your people, schedules, and attendance into focus. A clear view of everything that keeps your campus moving.</p><div className="hero-actions"><Link className="primary-link" href="/manager/classes"><Layers size={16}/>Manage classes</Link><Link className="secondary-link" href="/manager/reports">Explore reports</Link></div></div><OrbitalScene compact/></div>
 {summary.error&&<p role="alert">{summary.error.message}</p>}<div className="grid grid-cols-2 gap-4 xl:grid-cols-4">{areas.map(({value,label,href,icon:Icon})=><Link href={href} key={value} className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={18}/></span></div><p className="metric-number"><AnimatedNumber value={summary.data?.[value]}/></p><p className="metric-foot">View {label.toLowerCase()}</p></Link>)}</div>
 <nav aria-label="Academic quick actions" className="flex flex-wrap gap-2">{[["Create class","/manager/classes?action=create"],["Add student","/manager/user?create=student"],["Add teacher","/manager/user?create=teacher"],["Create course","/manager/courses?action=create"]].map(([label,href])=><Link className="secondary-link" key={href} href={href}>{label}</Link>)}</nav>
 <DashboardAnalytics role="manager" />
<div className="insight-grid"><section className="experience-panel"><div className="panel-heading"><div><h2>Make room for learning</h2><p className="panel-subtitle">Your everyday campus essentials</p></div></div><Link href="/manager/enrollments" className="quick-action"><GraduationCap size={24}/><div><strong>Connect students to their courses</strong><p>Manage enrollments and keep every learner on track.</p></div></Link><Link href="/manager/timetable" className="quick-action"><CalendarDays size={24}/><div><strong>Give the week a little structure</strong><p>Build your timetable and generate lecture schedules.</p></div></Link><Link href="/manager/reports" className="quick-action"><ChartNoAxesCombined size={24}/><div><strong>Turn attendance into understanding</strong><p>Review course attendance and export clear reports.</p></div></Link><Link href="/manager/lectures" className="secondary-link mt-5">Review lectures & requests</Link></section><CampusCalendar description="Browse dates here. Open Timetable or Lectures to view your scheduled teaching."/></div></section>;
}
