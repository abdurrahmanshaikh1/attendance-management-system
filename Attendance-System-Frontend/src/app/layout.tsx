import type { Metadata } from "next";
import "./globals.css";
import Wrapper from "@/components/hoc/Wrapper";
import AuthProvider from "@/components/hoc/AuthProvider";

export const metadata: Metadata = {
  title: "Attendance Management System",
  description: "Manage classes, run attendance sessions, and review attendance records.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">
        <Wrapper><AuthProvider>{children}</AuthProvider></Wrapper>
      </body>
    </html>
  );
}
