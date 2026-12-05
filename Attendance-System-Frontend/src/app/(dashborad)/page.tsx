"use client";

import { useState } from "react";
import { captureCameraFrame, useCamera } from "@/hooks/useCamera";
import { readAttendanceToken } from "@/lib/attendanceToken";
import DashboardAnalytics from "@/components/experience/DashboardAnalytics";
import Link from "next/link";
import {AttendanceInsights,CampusCalendar} from "@/components/experience/Insights";
import OrbitalScene from "@/components/experience/OrbitalScene";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import QrScanner from "@/components/student/QrScanner";
import { getMyAttendance } from "@/api/attendance/getMyAttendance";
import api from "@/config/axios";

type Enrollment = { _id: string; course: { name: string; code: string } };

function position() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Location is unavailable in this browser."));
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error("Allow location access and try again.")), {
      enableHighAccuracy: true, timeout: 12000, maximumAge: 0,
    });
  });
}

export default function StudentDashboard() {
  const queries = useQueryClient();
  const [course, setCourse] = useState("");
  const [scanning, setScanning] = useState(false);
  const [token, setToken] = useState("");
  const { video, status: cameraStatus, error: cameraError, start: startCamera, stop: stopCamera } = useCamera("user");
  const opening = cameraStatus === "opening";
  const [scanError, setScanError] = useState("");

  const courses = useQuery({
    queryKey: ["student-courses"],
    queryFn: async () => (await api.get<{ data: Enrollment[] }>("/api/course/mycourses")).data.data,
  });
  const history = useQuery({
    queryKey: ["myAttendance", course],
    queryFn: () => getMyAttendance(course),
    enabled: Boolean(course),
  });
  const mark = useMutation({
    mutationFn: async () => {
      const faceImage = captureCameraFrame(video.current).toDataURL("image/jpeg", 0.8);
      const { coords } = await position();
      return api.post("/api/attendance/markattendance", {
        qrToken: token, latitude: coords.latitude, longitude: coords.longitude, accuracy:coords.accuracy, faceImage,
      });
    },
    onSuccess: async () => {
      stopCamera();
      await queries.invalidateQueries({ queryKey: ["myAttendance"] });
    },
  });

  function chooseScan(value: string) {
    try {
      setToken(readAttendanceToken(value));
      setScanError("");
      setScanning(false);
      return true;
    } catch (error) {
      setScanError((error as Error).message);
      return false;
    }
  }

  function reset() {
    stopCamera();
    mark.reset();
    setToken("");
    setScanError("");
  }

  const panel = "rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5";
  const primary = "rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--background)] disabled:opacity-50";

  return (
    <section className="mx-auto max-w-6xl space-y-6 text-[var(--foreground)]">

<div className="hero-panel"><div className="hero-copy"><p className="eyebrow">YOUR LEARNING JOURNEY</p><h1>My attendance</h1><p>Check in to your classroom and follow your progress. Every lecture is another step forward.</p><div className="hero-actions"><Link href="/attendance" className="primary-link">Check in to a lecture</Link><a href="#history" className="secondary-link">View my history</a></div></div><OrbitalScene compact/></div>
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section id="check-in" className={panel}>
          <h2 className="text-xl font-semibold">Check in to a lecture</h2>
          <p className="my-3 text-sm text-[var(--muted)]">Scan the classroom QR code, then use your camera and location to check in.</p>
          {!token && !scanning && <button className={primary} onClick={() => setScanning(true)}>Scan QR code</button>}
          {scanning && (
            <div className="space-y-3">
              <QrScanner onScan={chooseScan} />
              <button onClick={() => setScanning(false)} className="text-sm text-[var(--primary)]">Cancel scan</button>
            </div>
          )}
          {token && !mark.isSuccess && (
            <div className="space-y-3">
              <p role="status" className="text-sm text-[var(--success)]">QR code scanned</p>
              <video ref={video} playsInline muted aria-label="Attendance camera preview"
                className={cameraStatus !== "idle" ? "aspect-video w-full rounded-xl bg-black object-contain" : "hidden"} />
              {cameraStatus === "ready"
                ? <button className={primary} disabled={mark.isPending} onClick={() => mark.mutate()}>{mark.isPending ? "Verifying…" : "Confirm check-in"}</button>
                : <button className={primary} disabled={opening} onClick={() => { mark.reset(); void startCamera(); }}>{opening ? "Opening camera…" : "Open camera"}</button>}
              {cameraStatus !== "idle" && <button type="button" disabled={mark.isPending} onClick={stopCamera} className="ml-3 text-sm text-[var(--primary)]">Close camera</button>}
              <button disabled={mark.isPending} onClick={reset} className="ml-3 text-sm text-[var(--primary)]">Scan again</button>
            </div>
          )}
          {mark.isSuccess && <div className="space-y-3"><p role="status" className="text-[var(--success)]">Attendance recorded.</p><button className={primary} onClick={reset}>Check in to another lecture</button></div>}
          {(scanError || cameraError || mark.error) && <p role="alert" className="mt-3 text-sm text-[var(--danger)]">{scanError || cameraError || mark.error?.message}</p>}
          <Link href="/profile" className="mt-4 block text-sm text-[var(--primary)] hover:underline">Manage face verification</Link>
        </section>
        <section id="history" className={panel}>
          <h2 className="text-xl font-semibold">Attendance history</h2>
          <label className="mt-4 block text-sm">Course
            <select value={course} onChange={(event) => setCourse(event.target.value)} className="mt-2 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5">
              <option value="">Select a course</option>
              {courses.data?.map((row) => <option value={row._id} key={row._id}>{row.course.name} ({row.course.code})</option>)}
            </select>
          </label>
          {(courses.isPending || (course && history.isPending)) && <p role="status" className="mt-4 text-sm">Loading…</p>}
          {(courses.error || history.error) && <p role="alert" className="mt-4 text-sm text-[var(--danger)]">{(courses.error ?? history.error)?.message}</p>}
          {courses.data?.length === 0 && <p className="mt-4 text-sm text-[var(--muted)]">Your manager hasn’t enrolled you in a course yet.</p>}
          {history.data && (
            <div className="mt-4">
              {history.data.total > 0 ? (
                <>
                  <p className="text-lg font-semibold">{history.data.percentage}% attendance</p>
                  <p className="text-sm text-[var(--muted)]">{history.data.present} of {history.data.total} completed lectures attended</p>
                  <ul className="mt-4 divide-y divide-white/10">{history.data.history.map((entry) => (
                    <li key={entry._id} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <div><p>{entry.topic || "Lecture"}</p><p className="text-[var(--muted)]">{new Date(entry.date).toLocaleDateString(undefined, { timeZone: "UTC" })} · {entry.startTime}</p></div>
                      <span className="capitalize">{entry.status}</span>
                    </li>
                  ))}</ul>
                </>
              ) : <p className="text-sm text-[var(--muted)]">No completed lectures for this course yet.</p>}
            </div>
          )}
        </section>
      </div>
      {history.data && <div className="insight-grid"><AttendanceInsights {...history.data}/><CampusCalendar entries={history.data.history.map(e=>({date:e.date,title:(e.topic||"Lecture")+" ? "+e.status}))} description="No completed lecture records on this date for the selected course."/></div>}
      <DashboardAnalytics role="student" />
    </section>
  );
}
