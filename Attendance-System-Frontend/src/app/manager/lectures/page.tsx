"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSemesters } from "@/features/semester/hooks/useSemesterApi";
import api from "@/config/axios";

type Lecture = {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  attendanceSessionId?: string;
  course?: { name: string };
  class?: { name: string };
  teacher?: { firstName: string; lastName: string };
};
type LectureRequest = {
  _id: string;
  type: "extra" | "cancel";
  reason: string;
  course?: { name: string };
  teacher?: { firstName: string; lastName: string };
};

export default function ManagerLecturesPage() {
  const [semester, setSemester] = useState("");
  const cache = useQueryClient();
  const semesters = useSemesters();
  const lectures = useQuery({
    queryKey: ["semester-lectures", semester],
    queryFn: async () => (await api.get<{ data: Lecture[] }>(`/api/lecture/semester/${semester}`)).data.data,
    enabled: Boolean(semester),
  });
  const requests = useQuery({
    queryKey: ["pending-lecture-requests"],
    queryFn: async () => (await api.get<{ data: LectureRequest[] }>("/api/lecture/requests/pending")).data.data,
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.patch(`/api/lecture/${id}/cancel`, {}),
    onSuccess: () => cache.invalidateQueries({ queryKey: ["semester-lectures", semester] }),
  });
  const review = useMutation({
    mutationFn: ({ id, status }: { id: string; status: "approved" | "rejected" }) =>
      api.patch(`/api/lecture/requests/${id}`, { status }),
    onSuccess: () => Promise.all([
      cache.invalidateQueries({ queryKey: ["pending-lecture-requests"] }),
      cache.invalidateQueries({ queryKey: ["semester-lectures"] }),
    ]),
  });
  const error = semesters.error || lectures.error || requests.error || cancel.error || review.error;
  const action = "rounded-lg border border-[var(--border)] px-3 py-1.5 text-sm disabled:opacity-50";

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-[var(--foreground)]">
      <h1 className="text-3xl font-semibold">Lectures</h1>
      {error && <p role="alert" className="text-[var(--danger)]">{error.message}</p>}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <label className="block text-sm">Semester
          <select value={semester} onChange={(event) => setSemester(event.target.value)} className="mt-2 block w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
            <option value="">Select a semester</option>
            {semesters.data?.map((row) => <option key={row._id} value={row._id}>{row.name}</option>)}
          </select>
        </label>
        {semester && lectures.isPending && <p role="status" className="mt-4 text-sm">Loading lectures…</p>}
        {lectures.data?.length === 0 && <p className="mt-4 text-sm text-[var(--muted)]">Generate lectures from the timetable to populate this semester.</p>}
        <ul className="mt-4 divide-y divide-white/10">
          {lectures.data?.map((lecture) => (
            <li key={lecture._id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="font-medium">{lecture.course?.name ?? "Lecture"} · {lecture.class?.name}</p>
                <p className="text-sm text-[var(--muted)]">{lecture.date.slice(0, 10)} · {lecture.startTime}–{lecture.endTime} · {lecture.teacher?.firstName} {lecture.teacher?.lastName}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm capitalize">{lecture.status}</span>
                {lecture.attendanceSessionId && <Link href={`/manager/attendance/${lecture.attendanceSessionId}`} className={action}>Attendance roster</Link>}
                {lecture.status === "scheduled" && <button disabled={cancel.isPending} onClick={() => cancel.mutate(lecture._id)} className={action}>Cancel lecture</button>}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-lg font-semibold">Pending lecture requests</h2>
        {requests.isPending && <p role="status" className="mt-3 text-sm">Loading requests…</p>}
        {requests.data?.length === 0 && <p className="mt-3 text-sm text-[var(--muted)]">No requests to review.</p>}
        <ul className="divide-y divide-white/10">{requests.data?.map((request) => (
          <li key={request._id} className="flex flex-wrap items-center justify-between gap-4 py-4">
            <div>
              <p className="font-medium">{request.course?.name ?? "Course"} · {request.type === "extra" ? "Extra lecture" : "Cancellation"}</p>
              <p className="text-sm text-[var(--muted)]">{request.teacher?.firstName} {request.teacher?.lastName} · {request.reason}</p>
            </div>
            <div className="flex gap-2">
              <button disabled={review.isPending} onClick={() => review.mutate({ id: request._id, status: "approved" })} className={action}>Approve</button>
              <button disabled={review.isPending} onClick={() => review.mutate({ id: request._id, status: "rejected" })} className={action}>Reject</button>
            </div>
          </li>
        ))}</ul>
      </section>
    </section>
  );
}
