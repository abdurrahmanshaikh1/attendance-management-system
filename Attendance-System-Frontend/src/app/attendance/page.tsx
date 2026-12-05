"use client";
import {useEffect, useState} from "react";
import {useQuery} from "@tanstack/react-query";
import Link from "next/link";
import Workspace from "@/components/experience/Workspace";
import SmartAttendance from "@/components/student/SmartAttendance";
import { readAttendanceToken } from "@/lib/attendanceToken";
export default function AttendancePage(){
 const [link, setLink] = useState<{ token: string; error?: string }>();
 useEffect(() => {
   function readLink() {
     const { hash } = window.location;
     if (!hash) {
       setLink({ token: sessionStorage.getItem("attendance-token") ?? "" });
       return;
     }
     try {
       const token = readAttendanceToken(window.location.href);
       sessionStorage.setItem("attendance-token", token);
       setLink({ token });
     } catch (error) {
       sessionStorage.removeItem("attendance-token");
       setLink({ token: "", error: (error as Error).message });
     }
     window.history.replaceState(null, "", "/attendance");
   }
   readLink();
   window.addEventListener("hashchange", readLink);
   return () => window.removeEventListener("hashchange", readLink);
 }, []);
 const me=useQuery({queryKey:["attendance-identity"],queryFn:async()=>{const r=await fetch("/api/auth/me",{cache:"no-store"});if(!r.ok)throw new Error("Unable to check your login.");return r.json() as Promise<{user:null|{firstName:string;role:string;isVerified:boolean}}>;}});
 if(!link || me.isPending)return <main className="standalone-card" role="status">Checking your account...</main>;
 const user=me.data?.user;
 if(!user||user.role!=="student"||!user.isVerified)return <main className="standalone-card"><h1>Student check-in</h1><p>{me.error?.message||"Sign in with your verified student account to continue. Your attendance link stays in this browser tab."}</p><Link className="primary-link mt-5" href="/login?redirect=/attendance">Sign in</Link>{user&&<Link className="secondary-link ml-3" href="/">My dashboard</Link>}</main>;
 return <Workspace user={{ firstName: user.firstName, role: user.role }}>
   {link.error && <p role="alert" className="mb-4">{link.error}</p>}
   <SmartAttendance key={link.token} initialToken={link.token}/>
 </Workspace>;
}
