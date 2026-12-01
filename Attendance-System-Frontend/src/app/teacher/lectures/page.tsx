"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TodayLecture } from "@/api/lecture/getTodaySchedule";
import api from "@/config/axios";

type Course = { _id: string; name: string; code: string };
type LectureRequest = { _id: string; type: string; status: string; reason: string; course?: { name: string } };

export default function TeacherLecturesPage() {
  const cache = useQueryClient();
  const [type, setType] = useState<"extra" | "cancel">("extra");
  const [course, setCourse] = useState("");
  const courses = useQuery({
    queryKey: ["teacher-lecture-courses"],
    queryFn: async () => (await api.get<{ data: Course[] }>("/api/course/teacher")).data.data,
  });
  const week = useQuery({
    queryKey: ["teacher-lecture-week"],
    queryFn: async () => (await api.get<{ data: (TodayLecture & { date: string })[] }>("/api/lecture/teacher/week")).data.data,
  });
  const requests = useQuery({
    queryKey: ["teacher-lecture-requests"],
    queryFn: async () => (await api.get<{ data: LectureRequest[] }>("/api/lecture/requests/teacher")).data.data,
  });
  const create = useMutation({
    mutationFn: (data: Record<string, FormDataEntryValue>) => api.post("/api/lecture/request", data),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["teacher-lecture-requests"] }),
  });
  const error = courses.error || week.error || requests.error || create.error;
  const field = "mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    create.mutate(Object.fromEntries(new FormData(event.currentTarget)));
  }

  return (
    <section className="mx-auto max-w-5xl space-y-6 text-[var(--foreground)]">
      <h1 className="text-3xl font-semibold">My lectures</h1>
      {error && <p role="alert" className="text-[var(--danger)]">{error.message}</p>}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Upcoming lectures</h2>
        {week.isPending && <p role="status" className="mt-3 text-sm">Loading schedule…</p>}
        {week.data?.length === 0 && <p className="mt-3 text-sm text-[var(--muted)]">There are no lectures on your schedule this week.</p>}
        <ul className="divide-y divide-white/10">{week.data?.map((lecture) => (
          <li key={lecture._id} className="flex flex-wrap justify-between gap-3 py-3">
            <div><p className="font-medium">{lecture.course?.name ?? "Lecture"}</p>
              <p className="text-sm text-[var(--muted)]">{lecture.date.slice(0, 10)} · {lecture.startTime}–{lecture.endTime}</p></div>
            <span className="text-sm capitalize">{lecture.status}</span>
          </li>
        ))}</ul>
      </section>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Request a schedule change</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm">Request type
            <select className={field} name="type" value={type} onChange={(event) => { create.reset(); setType(event.target.value as "extra" | "cancel"); }}>
              <option value="extra">Add a lecture</option><option value="cancel">Cancel a lecture</option>
            </select>
          </label>
          <label className="text-sm">Course
            <select className={field} name="course" required value={course} onChange={(event) => setCourse(event.target.value)}>
              <option value="">Choose a course</option>
              {courses.data?.map((row) => <option key={row._id} value={row._id}>{row.name} ({row.code})</option>)}
            </select>
          </label>
        </div>
        {type === "extra" ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="text-sm">Date <input required name="requestedDate" type="date" className={field} /></label>
            <label className="text-sm">Start time <input required name="requestedStartTime" type="time" className={field} /></label>
            <label className="text-sm">End time <input required name="requestedEndTime" type="time" className={field} /></label>
          </div>
        ) : (
          <label className="block text-sm">Scheduled lecture
            <select required name="lectureToCancel" key={course} className={field}>
              <option value="">Select a lecture</option>
              {week.data?.filter((row) => row.status === "scheduled" && row.course?._id === course).map((row) => (
                <option key={row._id} value={row._id}>{row.date.slice(0, 10)} · {row.startTime}–{row.endTime}</option>
              ))}
            </select>
          </label>
        )}
        <label className="block text-sm">Reason <textarea name="reason" required maxLength={500} rows={3} className={field} /></label>
        <button disabled={create.isPending || !course} className="rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-[var(--background)] disabled:opacity-50">Submit request</button>
        {create.isSuccess && <p role="status" className="text-sm">Request submitted for manager review.</p>}
      </form>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">My requests</h2>
        {requests.data?.length === 0 && <p className="mt-3 text-sm text-[var(--muted)]">You haven’t submitted a request.</p>}
        <ul className="divide-y divide-white/10">{requests.data?.map((row) => (
          <li key={row._id} className="flex flex-wrap justify-between gap-3 py-3">
            <div><p>{row.course?.name ?? "Course"} · {row.type === "extra" ? "Extra lecture" : "Cancellation"}</p>
              <p className="text-sm text-[var(--muted)]">{row.reason}</p></div>
            <span className="text-sm capitalize">{row.status}</span>
          </li>
        ))}</ul>
      </section>
    </section>
  );
}
