"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {ProgressRing} from "@/components/experience/Insights";
import { Download } from "lucide-react";
import api from "@/config/axios";
import { getStudentsWithAttendance } from "@/api/enrollment/getStudentsWithAttendance";

type Course = { _id: string; name: string; code: string };

function csvCell(value: string | number) {
  const text = String(value);
  return '"' + (/^\s*[=+\-@\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export default function ReportsPage({ scope = "manager" }: { scope?: "manager" | "teacher" }) {
  const [selected, setSelected] = useState("");
  const courses = useQuery({
    queryKey: ["report-courses", scope],
    queryFn: async () => (await api.get<{ data: Course[] }>(scope === "teacher" ? "/api/course/teacher" : "/api/course/allcourses")).data.data,
  });
  const rows = useQuery({
    queryKey: ["report-students", selected],
    queryFn: () => getStudentsWithAttendance(selected),
    enabled: Boolean(selected),
  });

  const [search,setSearch] = useState("");
  const [belowOnly,setBelowOnly] = useState(false);
  const filtered = rows.data?.filter(row =>
    (!belowOnly || row.isDefaulter) && [row.student.firstName,row.student.lastName,row.student.email].join(" ").toLowerCase().includes(search.trim().toLowerCase())
  );
  function download() {
    if (!filtered?.length) return;
    const headings = ["Student", "Email", "Attended", "Lectures", "Attendance %"];
    const data = filtered.map(({ student, present, totalLectures, attendancePercentage }) =>
      [`${student.firstName} ${student.lastName}`, student.email, present, totalLectures, attendancePercentage ?? ""]
    );
    const url = URL.createObjectURL(new Blob([[headings, ...data].map((row) => row.map(csvCell).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "attendance-report.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-[var(--foreground)]">
      <header>
        <h1 className="text-3xl font-semibold">Attendance reports</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Review student attendance across completed lectures.</p>
      </header>
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <label className="block flex-1 text-sm">
          Course
          <select value={selected} onChange={(event) => setSelected(event.target.value)}
            className="mt-2 block w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
            <option value="">Select a course</option>
            {courses.data?.map((course) => <option key={course._id} value={course._id}>{course.name} ({course.code})</option>)}
          </select>
        </label>
        <button onClick={download} disabled={!filtered?.length}
          className="flex items-center gap-2 rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--background)] disabled:opacity-40">
          <Download size={16} /> Download CSV
        </button>
      </div>
      {courses.isPending && <p role="status">Loading courses…</p>}
      {courses.isError && <p role="alert">{courses.error.message}</p>}
      {courses.data?.length === 0 && <p className="text-[var(--muted)]">No courses are available.</p>}
      {selected && rows.isPending && <p role="status">Loading attendance…</p>}
      {rows.isError && <p role="alert">{rows.error.message}</p>}
      {rows.data?.length === 0 && <p className="text-[var(--muted)]">No active students are enrolled in this course.</p>}
      {Boolean(rows.data?.length) && <div className="experience-panel ring-wrap"><ProgressRing value={rows.data!.reduce((sum,r)=>sum+r.present,0)/Math.max(1,rows.data!.reduce((sum,r)=>sum+r.totalLectures,0))*100} label="Course attendance"/><div><h2 className="text-xl font-semibold">The bigger picture</h2><p className="panel-subtitle">Attendance across all student lecture records in this course.</p><p className="mt-3 text-sm">{rows.data!.filter(r=>r.isDefaulter).length} students below 75% attendance</p></div></div>}
      {Boolean(rows.data?.length) && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <div className="flex flex-wrap items-center gap-4 p-4"><label>Find student <input value={search} onChange={e=>setSearch(e.target.value)} type="search" className="rounded border p-2"/></label><label><input type="checkbox" checked={belowOnly} onChange={e=>setBelowOnly(e.target.checked)}/> Below 75%</label></div>
          {!filtered?.length && <p className="p-4">No students match these filters.</p>}
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-[var(--muted)]">
              <tr>{["Student", "Attended", "Lectures", "Attendance"].map((heading) => <th key={heading} scope="col" className="p-4">{heading}</th>)}</tr>
            </thead>
            <tbody>{filtered?.map((row) => (
              <tr key={row.enrollmentId} className="border-b border-white/5">
                <th scope="row" className="p-4 font-medium">{row.student.firstName} {row.student.lastName}<span className="block text-xs font-normal text-[var(--muted)]">{row.student.email}</span></th>
                <td className="p-4">{row.present}</td><td className="p-4">{row.totalLectures}</td>
                <td className={`p-4 font-medium ${row.isDefaulter ? "text-[var(--danger)]" : ""}`}>
                  {row.attendancePercentage === null ? "—" : `${row.attendancePercentage}%`}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
