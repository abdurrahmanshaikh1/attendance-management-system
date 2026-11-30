"use client";
import {useEffect} from "react";
import {useQuery} from "@tanstack/react-query";
import Link from "next/link";
import Workspace from "@/components/experience/Workspace";
import SmartAttendance,{readAttendanceToken} from "@/components/student/SmartAttendance";
export default function AttendancePage(){
 useEffect(()=>{if(window.location.hash){try{sessionStorage.setItem("attendance-token",readAttendanceToken(window.location.href));window.history.replaceState(null,"","/attendance");}catch{sessionStorage.removeItem("attendance-token");}}},[]);
 const me=useQuery({queryKey:["attendance-identity"],queryFn:async()=>{const r=await fetch("/api/auth/me",{cache:"no-store"});if(!r.ok)throw new Error("Unable to check your login.");return r.json() as Promise<{user:null|{firstName:string;role:string;isVerified:boolean}}>;}});
 if(me.isPending)return <main className="standalone-card" role="status">Checking your account...</main>;
 const user=me.data?.user;
 if(!user||user.role!=="student"||!user.isVerified)return <main className="standalone-card"><h1>Student check-in</h1><p>{me.error?.message||"Sign in with your verified student account to continue. Your attendance link stays in this browser tab."}</p><Link className="primary-link mt-5" href="/login?redirect=/attendance">Sign in</Link>{user&&<Link className="secondary-link ml-3" href="/">My dashboard</Link>}</main>;
 return <Workspace user={{ firstName: user.firstName, role: user.role }}><SmartAttendance/></Workspace>;
}
