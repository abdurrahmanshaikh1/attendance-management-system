"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { useGetTodaySchedule } from "@/features/lecture/hooks/useLectureApi";
import SessionInsights from "./SessionInsights";
import api from "@/config/axios";

type Session = { _id: string; status: "open" | "closed"; method: string; qrToken?: string; qrExpiresAt?: string; radius?:number; expiresAt?:string; emailError?:string };

export default function QRGeneratorPage() {
  const queryClient = useQueryClient();
  const { data, isPending, error } = useGetTodaySchedule();
  const [radius,setRadius]=useState(50);
  const [durationMinutes,setDuration]=useState(15);
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const [lectureId, setLectureId] = useState("");
  const [clock, setClock] = useState(0);
  const lectures = data?.filter((lecture) => ["scheduled", "ongoing"].includes(lecture.status)) ?? [];
  const live = useQuery({
    queryKey: ["open-attendance-session", lectureId],
    queryFn: async () => (await api.get<{ data: Session | null }>(`/api/session/attendance/lecture/${lectureId}`)).data.data,
    enabled: Boolean(lectureId), refetchInterval:5000,
  });
  const start = useMutation({
    mutationFn: async (method: "qr" | "manual") => {
      let location={};
      if(method==="qr") {const position=await new Promise<GeolocationPosition>((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error("GPS is unavailable."));navigator.geolocation.getCurrentPosition(resolve,()=>reject(new Error("Allow precise location access to start QR attendance.")),{enableHighAccuracy:true,maximumAge:0,timeout:15000});});location={latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy};}
      return (await api.post<{data:Session}>("/api/session/start",{lectureId,method,...location,radius,durationMinutes})).data.data;
    },
    onSuccess: async (session) => {
      setClock(Date.now());
      queryClient.setQueryData(["open-attendance-session", lectureId], session);
      await queryClient.invalidateQueries({ queryKey: ["todaySchedule"] });
    },
  });
  const refresh=useMutation({mutationFn:async()=>api.post("/api/session/"+live.data?._id+"/refresh"),onSuccess:()=>live.refetch()});
  const session = live.data;
  const expiresAt = session?.qrExpiresAt;
  useEffect(() => {
    if (!expiresAt) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  const remaining = expiresAt && clock ? Math.max(0, Math.ceil((Date.parse(expiresAt) - clock) / 1000)) : null;

  return (
    <section className="mx-auto max-w-4xl space-y-6 text-[var(--foreground)]">
      <header>
        <h1 className="text-3xl font-semibold">Attendance sessions</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">Start a check-in for one of today’s lectures.</p>
      </header>
      {isPending && <p role="status">Loading lectures…</p>}
      {error && <p role="alert">{error.message}</p>}
      {!isPending && !error && !lectures.length && <p className="rounded-2xl border border-[var(--border)] p-5 text-[var(--muted)]">No lectures are available for attendance today.</p>}
      {lectures.length > 0 && (
        <label className="block rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-sm">
          Lecture
          <select value={lectureId} disabled={start.isPending} onChange={(event) => { start.reset(); setLectureId(event.target.value); }}
            className="mt-2 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3">
            <option value="">Choose a lecture</option>
            {lectures.map((lecture) => <option key={lecture._id} value={lecture._id}>
              {lecture.startTime}–{lecture.endTime} · {lecture.course?.name || "Lecture"} · {lecture.class?.name}
            </option>)}
          </select>
        </label>
      )}
      {lectureId && live.isPending && <p role="status">Checking for an open session…</p>}
      {live.error && <p role="alert">{live.error.message}</p>}
      {refresh.error && <p role="alert">{refresh.error.message}</p>}
      {start.error && <p role="alert">{start.error.message}</p>}
      {lectureId && live.isSuccess && !session && (
        <div className="experience-panel flex flex-wrap items-end gap-3"><label>Radius (metres)<input type="number" min="10" max="500" value={radius} onChange={e=>setRadius(Number(e.target.value))} className="mt-2 block w-36 rounded-lg bg-[var(--surface)] p-3"/></label><label>Duration (minutes)<input type="number" min="1" max="120" value={durationMinutes} onChange={e=>setDuration(Number(e.target.value))} className="mt-2 block w-36 rounded-lg bg-[var(--surface)] p-3"/></label>
          <button disabled={start.isPending} onClick={() => start.mutate("qr")} className="rounded-lg bg-[var(--primary)] px-4 py-2.5 font-semibold text-[var(--background)] disabled:opacity-50">Start QR check-in</button>
          <button disabled={start.isPending} onClick={() => start.mutate("manual")} className="rounded-lg border border-[var(--border)] px-4 py-2.5 disabled:opacity-50">Start manual attendance</button>
        </div>
      )}
      {session && (
        <div className="flex flex-col items-start gap-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          {session.qrToken && remaining !== 0 && (
            <div className="rounded-xl bg-white p-4"><QRCodeSVG value={`${origin}/attendance#token=${session.qrToken}`} size={224} level="M" title="Scan to check in" /></div>
          )}
          {remaining !== null && remaining > 0 && <p className="text-sm text-[var(--muted)]">Code expires in {Math.floor(remaining / 60)}m {remaining % 60}s.</p>}
          {remaining === 0 ? <p role="status">Session expired. The roster will close automatically.</p> : session.qrToken && <button disabled={refresh.isPending} onClick={()=>refresh.mutate()} className="secondary-link">Refresh QR (invalidate previous code)</button>}
          {session.radius&&<div className="radius-visual" role="img" aria-label={`Classroom geofence: ${session.radius} metres`}><span>{session.radius} m<br/><small>classroom radius</small></span></div>}
          {session.emailError&&<p role="alert">{session.emailError}</p>}
          <Link href={`/teacher/attendance/${session._id}`} className="rounded-lg bg-[var(--primary)] px-4 py-2.5 font-semibold text-[var(--background)]">Open attendance roster</Link>
        </div>
      )}
      {session&&<SessionInsights id={session._id}/>}
    </section>
  );
}
