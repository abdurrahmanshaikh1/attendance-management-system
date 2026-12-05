"use client";
import { useState } from "react";
import { captureCameraFrame, useCamera } from "@/hooks/useCamera";
import { readAttendanceToken } from "@/lib/attendanceToken";
import {useQuery,useMutation} from "@tanstack/react-query";
import api from "@/config/axios";
import QrScanner from "./QrScanner";
type Active={_id:string;qrToken:string;qrExpiresAt:string;radius:number;lecture:{class:{name:string};course:{name:string}}};

function locate(){return new Promise<GeolocationPosition>((resolve,reject)=>{if(!navigator.geolocation)return reject(new Error("Location is not available."));navigator.geolocation.getCurrentPosition(resolve,()=>reject(new Error("Allow location access and retry. Move near a window if GPS is unavailable.")),{enableHighAccuracy:true,timeout:15000,maximumAge:0});});}
export default function SmartAttendance({initialToken}: {initialToken: string}){
 const [token,setToken]=useState(initialToken);
 const [scanning,setScanning]=useState(false);
 const [message,setMessage]=useState("");
 const { video, status: cameraStatus, error: cameraError, start: startCamera, stop: stopCamera } = useCamera("user");
 const opening = cameraStatus === "opening";
 const sessions=useQuery({queryKey:["active-qr-sessions"],queryFn:async()=>(await api.get<{data:Active[]}>("/api/session/active")).data.data,refetchInterval:10000});
 const preflight=useMutation({mutationFn:async()=>{const {coords}=await locate();return (await api.post<{data:{message:string;distance:number;radius:number}}>("/api/attendance/preflight",{qrToken:token,latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy})).data.data;}});
 const mark = useMutation({
   mutationFn: async () => {
     const faceImage = captureCameraFrame(video.current).toDataURL("image/jpeg", 0.8);
     const { coords } = await locate();
     return api.post("/api/attendance/markattendance", {
       qrToken: token, latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy, faceImage,
     });
   },
   onSuccess: () => {
     stopCamera();
     if (sessionStorage.getItem("attendance-token") === token) sessionStorage.removeItem("attendance-token");
     void sessions.refetch();
   },
 });
 const busy = preflight.isPending || mark.isPending;
 function choose(value: string) {
   if (busy || opening) return false;
   try {
     const next = readAttendanceToken(value);
     stopCamera();
     setToken(next);
     sessionStorage.setItem("attendance-token", next);
     setScanning(false);
     preflight.reset();
     mark.reset();
     setMessage("");
     return true;
   } catch (error) {
     setMessage((error as Error).message);
     return false;
   }
 }
 function toggleScan() {
   stopCamera();
   setMessage("");
   setScanning(!scanning);
 }
 function checkLocation() {
   stopCamera();
   setMessage("");
   mark.reset();
   preflight.mutate();
 }
 return <section className="mx-auto max-w-5xl space-y-6"><header><p className="eyebrow">VERIFIED PRESENCE</p><h1>Smart attendance</h1><p className="mt-3 text-sm text-[var(--muted)]">Open an active session or scan your teacher’s QR. Verify your location, then capture your face.</p></header><div className="grid gap-4 md:grid-cols-2">{sessions.data?.map(s=><button className="metric-card text-left" key={s._id} disabled={busy || opening} onClick={()=>choose(s.qrToken)}><h2 className="text-lg">{s.lecture.class.name}</h2><p>{s.lecture.course.name}</p><p className="metric-foot mt-2">{s.radius} m radius · expires {new Date(s.qrExpiresAt).toLocaleTimeString()}</p></button>)}</div>{sessions.isPending&&<p role="status">Loading active sessions...</p>}{sessions.data?.length===0&&<p>No active sessions for your enrollments.</p>}<button className="secondary-link" disabled={busy} onClick={toggleScan}>{scanning?"Cancel scan":"Scan classroom QR"}</button>{scanning&&<QrScanner onScan={choose}/>}
 {token&&<div className="experience-panel space-y-5"><h2 className="text-xl">Complete your check-in</h2><ol className="flex flex-wrap gap-5 text-sm"><li>1. QR selected</li><li>{preflight.isSuccess?"2. Location verified":"2. Verify location"}</li><li>{mark.isSuccess?"3. Attendance recorded":"3. Face verification"}</li></ol>{!mark.isSuccess&&<button disabled={busy || scanning} className="primary-link" onClick={checkLocation}>{preflight.isPending?"Checking GPS...":"Verify QR & location"}</button>}{preflight.data&&<p role="status" className="text-[var(--primary)]">{preflight.data.message} Distance: {preflight.data.distance} m / {preflight.data.radius} m.</p>}{preflight.isSuccess&&!mark.isSuccess&&<div className="space-y-4"><video ref={video} playsInline muted aria-label="Live attendance camera" className={cameraStatus !== "idle" ? "aspect-video w-full max-w-lg rounded-xl bg-black object-contain" : "hidden"}/>{cameraStatus === "ready" ?<button className="primary-link" disabled={busy || scanning} onClick={()=>mark.mutate()}>{mark.isPending?"Verifying face and location...":"Capture & mark attendance"}</button>:<button className="primary-link" disabled={busy || scanning || opening} onClick={() => { setMessage(""); mark.reset(); void startCamera(); }}>{opening?"Opening camera...":"Open live camera"}</button>}{cameraStatus !== "idle" && <button type="button" className="secondary-link" disabled={mark.isPending} onClick={stopCamera}>Close camera</button>}<p className="text-sm text-[var(--muted)]">Keep exactly one face visible. Location is checked again when you submit.</p></div>}{mark.isSuccess&&<div role="status" className="rounded-xl border border-[var(--primary)]/30 p-5 text-[var(--primary)]">Attendance recorded successfully. Your teacher’s roster will update automatically.</div>}</div>}
 {(message||cameraError||preflight.error||mark.error||sessions.error)&&<p role="alert">{message||cameraError||preflight.error?.message||mark.error?.message||sessions.error?.message}</p>}<a className="secondary-link" href="/profile">Manage face verification</a></section>;
}
