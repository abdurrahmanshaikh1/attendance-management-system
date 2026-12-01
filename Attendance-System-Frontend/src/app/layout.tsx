import type { Metadata } from "next";
import "./globals.css";
import Wrapper from "@/components/hoc/Wrapper";
import AuthProvider from "@/components/hoc/AuthProvider";

const isAttendanceQa = process.env.ATTENDANCE_QA === "1";

export const metadata: Metadata = {
  title: "Attendance Management System",
  description: "Manage classes, run attendance sessions, and review attendance records.",
  // Keep the app's own theme in control during browser QA.
  other: isAttendanceQa ? { "darkreader-lock": "true" } : undefined,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      {/* ColorZilla can add a body attribute before React hydrates in the QA browser. */}
      <body className="antialiased" suppressHydrationWarning={isAttendanceQa}>
        <script dangerouslySetInnerHTML={{ __html: `try{const stored=localStorage.getItem("attendance-theme");document.documentElement.dataset.theme=stored==="light"||stored==="dark"?stored:matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";}catch{document.documentElement.dataset.theme="dark";}` }} />
        <Wrapper><AuthProvider>{children}</AuthProvider></Wrapper>
      </body>
    </html>
  );
}
