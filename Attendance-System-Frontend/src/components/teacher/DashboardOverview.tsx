"use client";

import DashboardAnalytics from "@/components/experience/DashboardAnalytics";
import Link from "next/link";
import OrbitalScene from "@/components/experience/OrbitalScene";
import {AnimatedNumber, CampusCalendar} from "@/components/experience/Insights";
import { useGetTodaySchedule } from "@/features/lecture/hooks/useLectureApi";

export default function TeacherDashboard() {
  const schedule = useGetTodaySchedule();
  const lectures = schedule.data ?? [];

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-[var(--foreground)]">
      <div className="hero-panel"><div className="hero-copy"><p className="eyebrow">YOUR TEACHING SPACE</p><h1>Teaching overview</h1><p>Your lectures, students, and attendance sessions. Everything you need for a more connected classroom.</p><div className="hero-actions"><Link href="/teacher/qr-generator" className="primary-link">Open attendance sessions</Link><Link href="/teacher/lectures" className="secondary-link">View lectures</Link></div></div><OrbitalScene compact/></div>
      <div className="grid grid-cols-2 gap-4"><div className="metric-card"><p className="metric-top">Lectures today</p><p className="metric-number"><AnimatedNumber value={schedule.isSuccess?lectures.length:undefined}/></p><p className="metric-foot">Your teaching schedule</p></div><div className="metric-card"><p className="metric-top">Completed today</p><p className="metric-number"><AnimatedNumber value={schedule.isSuccess?lectures.filter(l=>l.status==="completed").length:undefined}/></p><p className="metric-foot">Completed lectures</p></div></div>
      <DashboardAnalytics role="teacher" />
{schedule.isPending && <p role="status">Loading your schedule…</p>}
      {schedule.error && <p role="alert">{schedule.error.message}</p>}
      {schedule.isSuccess && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <h2 className="border-b border-[var(--border)] p-5 text-lg font-semibold">Today’s lectures</h2>
          {lectures.length === 0 && <p className="p-5 text-[var(--muted)]">There are no lectures scheduled for today.</p>}
          {lectures.map((lecture) => (
            <div key={lecture._id} className="flex flex-wrap items-center justify-between gap-3 border-b border-white/5 p-5">
              <div><h3 className="font-semibold">{lecture.course?.name || "Lecture"}</h3>
                <p className="text-sm text-[var(--muted)]">{lecture.class?.name} · {lecture.startTime}–{lecture.endTime}</p></div>
              <span className="rounded-full bg-white/5 px-3 py-1 text-sm capitalize">{lecture.status}</span>
            </div>
          ))}
        </div>
      )}
      <CampusCalendar description="This calendar highlights today?s loaded lectures. Open Lectures for the full schedule." entries={lectures.map(l=>({date: new Date().toLocaleDateString("en-CA"),title:(l.course?.name||"Lecture")+" ? "+l.startTime}))}/>
      <nav aria-label="Teacher tools" className="flex flex-wrap gap-4 text-sm">
        <Link href="/teacher/lectures" className="text-[var(--primary)] hover:underline">Lecture schedule and requests</Link>
        <Link href="/teacher/courses" className="text-[var(--primary)] hover:underline">My courses</Link>
        <Link href="/teacher/students" className="text-[var(--primary)] hover:underline">Student attendance</Link>
        <Link href="/teacher/reports" className="text-[var(--primary)] hover:underline">Attendance reports</Link>
      </nav>
    </section>
  );
}
