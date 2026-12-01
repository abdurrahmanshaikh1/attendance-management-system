"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useManualMark } from "@/features/attendance/hooks/useAttendanceApi";
import { useCloseSession, useGetLiveSession } from "@/features/session/hooks/useSessionApi";
import SessionInsights from "@/components/teacher/SessionInsights";
import api from "@/config/axios";

const statuses = ["present", "late", "absent"] as const;

export default function AttendanceRoster({ scope }: { scope: "manager" | "teacher" }) {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const roster = useGetLiveSession(id);
  const session = useQuery({
    queryKey: ["attendance-session", id],
    queryFn: async () => (await api.get<{ data: { status: string } }>(`/api/session/${id}`)).data.data,
  });
  const close = useCloseSession();
  const mark = useManualMark();
  const records = roster.data ?? [];
  const error = roster.error || session.error || close.error || mark.error;

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-[var(--foreground)]">
      <Link href={scope === "teacher" ? "/teacher/qr-generator" : "/manager/lectures"}
        className="text-sm text-[var(--primary)] hover:underline">Back to {scope === "teacher" ? "attendance sessions" : "lectures"}</Link>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Attendance roster</h1>
        {session.data?.status === "open" && <button disabled={close.isPending || mark.isPending}
          onClick={() => close.mutate(id, { onSuccess: async () => {
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["attendance-session", id] }),
              queryClient.invalidateQueries({ queryKey: ["todaySchedule"] }),
              queryClient.invalidateQueries({ queryKey: ["open-attendance-session"] }),
              queryClient.invalidateQueries({ queryKey: ["semester-lectures"] }),
            ]);
          } })}
          className="rounded-lg bg-[var(--danger)] px-4 py-2.5 text-sm font-semibold text-[#201010] disabled:opacity-50">
          {close.isPending ? "Closing…" : "Close session and mark remaining absent"}
        </button>}
        {session.data?.status === "closed" && <p role="status" className="text-sm text-[var(--muted)]">Session closed</p>}
      </header>
      {roster.isSuccess && <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{["present","late","absent","unmarked"].map(status=><div className="metric-card" key={status}><p className="metric-top capitalize">{status}</p><p className="metric-number">{records.filter(r=>r.status===status).length}</p><p className="metric-foot">Students in this session</p></div>)}</div>}
      {(roster.isPending || session.isPending) && <p role="status">Loading attendance…</p>}
      {error && <p role="alert" className="text-[var(--danger)]">{error.message}</p>}
      {roster.isSuccess && records.length === 0 && <p className="text-[var(--muted)]">No students are enrolled in this course.</p>}
      {records.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[var(--border)] text-[var(--muted)]">
              <tr><th scope="col" className="p-4">Student</th><th scope="col" className="p-4">Status</th><th scope="col" className="p-4">Method</th></tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.student._id} className="border-b border-white/5">
                  <th scope="row" className="p-4 font-medium">{record.student.firstName} {record.student.lastName}
                    <span className="block text-xs font-normal text-[var(--muted)]">{record.student.email}</span>
                  </th>
                  <td className="p-4">
                    <select value={record.status} aria-label={`Attendance for ${record.student.firstName} ${record.student.lastName}`}
                      disabled={mark.isPending || close.isPending}
                      onChange={(event) => mark.mutate({ sessionId: id, data: { studentId: record.student._id, status: event.target.value } })}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 capitalize">
                      {record.status === "unmarked" && <option value="unmarked" disabled>Unmarked</option>}
                      {statuses.map((status) => <option value={status} key={status}>{status}</option>)}
                    </select>
                  </td>
                  <td className="p-4 capitalize">{record.markedBy || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <SessionInsights id={id}/>
    </section>
  );
}
