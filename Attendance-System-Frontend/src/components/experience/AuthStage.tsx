import Link from "next/link";
import { ScanFace } from "lucide-react";
import OrbitalScene from "./OrbitalScene";
export default function AuthStage({children}: {children: React.ReactNode}) {
 return <div className="auth-stage"><section className="auth-story"><Link href="/login" className="brand"><span className="brand-mark"><ScanFace size={23}/></span>AttendAI<span className="brand-edition">CAMPUS</span></Link><div className="auth-heading"><p className="eyebrow">EVERY PRESENCE MATTERS</p><h1>A smarter campus.<br/><span>A human connection.</span></h1><p>Less administration. More time for what matters.<br/>Your entire attendance experience, in one place.</p></div><OrbitalScene/><div className="auth-foot"><span>Face verification</span><span>Connected classrooms</span><span>Clear insights</span></div></section><section className="auth-form-area">{children}<p className="auth-note">AttendAI · Built around your campus</p></section></div>;
}
