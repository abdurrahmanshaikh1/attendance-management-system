"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import api from "@/config/axios";

type Counts = { present: number; late: number; absent: number };
type Period = Counts & { _id: string };
type Stats = {
  programs: (Counts & { _id: { id: string; name: string } })[];
  newPeople?: { _id:string;firstName:string;lastName:string;roleId:{name:string};createdAt:string }[];
  myClasses?: { _id:string;name:string;course?:{name:string};semester?:{name:string} }[];
  totals: Counts[]; daily: Period[]; monthly: Period[];
  subjects: (Counts & { _id: { id: string; name: string } })[];
  recent: { name: string; status: string; markedAt: string }[];
  activeSemesters?: number; assignedClasses?: number; assignedStudents?: number;
  newClasses?: { _id: string; name: string; createdAt: string }[];
};
function percentage(row: Counts) {
  return Math.round(100 * (row.present + row.late) / (row.present + row.late + row.absent));
}
export default function DashboardAnalytics({ role }: { role: "manager" | "teacher" | "student" }) {
  const [weekStart] = useState(() => new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10));
  const [period, setPeriod] = useState<"daily" | "monthly">("daily");
  const query = useQuery({ queryKey: ["attendance-dashboard", role], queryFn: async () =>
    (await api.get<{ data: Stats }>("/api/attendance/dashboard")).data.data });
  if (query.isPending) return <p role="status">Loading attendance summary…</p>;
  if (query.error || !query.data) return <p role="alert">Attendance summary could not load. <button onClick={() => query.refetch()}>Retry</button></p>;
  const stats = query.data;
  const total = stats.totals[0];
  const today = new Date().toISOString().slice(0, 10);
  const todayCount = stats.daily.find(row => row._id === today);
  const rows = period === "daily" ? stats.daily.filter(row => row._id >= weekStart) : stats.monthly;
  const metrics = [
    ["Attendance rate", total ? percentage(total) + "%" : "—"],
    ["Present or late today", todayCount ? todayCount.present + todayCount.late : 0],
    ["Recorded absences", total?.absent ?? 0],
    ...(role === "manager" ? [["Active semesters", stats.activeSemesters]] : []),
    ...(role === "teacher" ? [["Assigned classes", stats.assignedClasses], ["Assigned students", stats.assignedStudents]] : []),
  ];
  return <section className="space-y-4" aria-label="Attendance analytics">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(([label,value]) =>
      <div key={label} className="metric-card"><p className="metric-top">{label}</p><strong className="metric-number">{value}</strong></div>)}</div>
    <div className="grid gap-4 lg:grid-cols-2"><article className="experience-panel">
      <header className="flex flex-wrap items-center justify-between gap-2"><h2>Attendance trend</h2>
      <select aria-label="Attendance period" value={period} onChange={e => setPeriod(e.target.value === "daily" ? "daily" : "monthly")}><option value="daily">Last 7 days</option><option value="monthly">By month</option></select></header>
      <p className="panel-subtitle">Present and late marks among recorded outcomes in completed lectures.</p>
      {[...rows].reverse().map(row => <div className="analytics-row" key={row._id}><span>{row._id}</span><progress aria-label={row._id} value={percentage(row)} max={100}/><strong>{percentage(row)}%</strong></div>)}
      {!rows.length && <p>No attendance recorded for this period.</p>}</article>
    <article className="experience-panel"><h2>Attendance by subject</h2>{stats.subjects.map(row =>
      <div className="analytics-row" key={row._id.id}><span>{row._id.name}</span><progress aria-label={row._id.name} value={percentage(row)} max={100}/><strong>{percentage(row)}%</strong></div>)}
      {!stats.subjects.length && <p>No completed subject records yet.</p>}</article></div>
    <article className="experience-panel"><h2>Recent attendance</h2>{stats.recent.map((row,i) =>
      <p key={i} className="activity-row"><span>{row.name}</span><span>{row.status} · {new Date(row.markedAt).toLocaleDateString()}</span></p>)}
      {!stats.recent.length && <p>No recent attendance activity.</p>}</article>
    {role === "manager" && <article className="experience-panel"><h2>Attendance by academic program</h2>{stats.programs.map(row => <div className="analytics-row" key={row._id.id}><span>{row._id.name}</span><progress aria-label={row._id.name} value={percentage(row)} max={100}/><strong>{percentage(row)}%</strong></div>)}{!stats.programs.length && <p>No linked program records yet.</p>}</article>}
    {stats.newPeople && <article className="experience-panel"><h2>Recently added people</h2>{stats.newPeople.map(person => <p className="activity-row" key={person._id}><span>{person.firstName} {person.lastName}</span><span>{person.roleId.name} ? {new Date(person.createdAt).toLocaleDateString()}</span></p>)}</article>}
    {stats.myClasses && <article className="experience-panel"><h2>My academic program</h2>{stats.myClasses.map(row => <p className="activity-row" key={row._id}><span>{row.name}</span><span>{[row.course?.name,row.semester?.name].filter(Boolean).join(" ? ")}</span></p>)}{!stats.myClasses.length && <p>No active enrollments.</p>}</article>}
    {stats.newClasses && <article className="experience-panel"><h2>Recently created classes</h2>{stats.newClasses.map(row => <p key={row._id} className="activity-row"><span>{row.name}</span><time>{new Date(row.createdAt).toLocaleDateString()}</time></p>)}{!stats.newClasses.length && <p>No classes yet.</p>}</article>}
  </section>;
}
