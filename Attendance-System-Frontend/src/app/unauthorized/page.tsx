import {getCurrentUser} from "@/lib/auth";
import Link from "next/link";
import {ShieldCheck} from "lucide-react";
import Logout from "@/features/auth/components/Logout";
export const dynamic="force-dynamic";
export default async function UnauthorizedPage(){const user=await getCurrentUser();const assigned=user&&["manager","teacher","student","admin"].includes(user.role);const home=user?.role==="student"?"/":"/"+user?.role;return <main className="standalone-card"><span className="brand-mark"><ShieldCheck size={24}/></span><p className="eyebrow mt-6">WORKSPACE ACCESS</p><h1>{user&&!assigned?"Your campus access is pending.":"This space needs a different role."}</h1><p>{user&&!assigned?"Your account is signed in. Ask your manager to assign your Teacher or Student role in People before opening a dashboard.":"Your current account does not have permission to open this page. Return to your workspace or sign in with the appropriate account."}</p><div className="mt-6">{assigned?<Link className="primary-link" href={home}>Open my workspace</Link>:!user?<Link className="primary-link" href="/login">Sign in</Link>:null}{user&&<div className="mt-4"><Logout/></div>}</div></main>;}
