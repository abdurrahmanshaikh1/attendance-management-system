import Workspace from "@/components/experience/Workspace";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isVerified) redirect("/un-verified");
  if (user.role === "manager" || user.role === "teacher") redirect(`/${user.role}`);
  if (user.role === "admin") redirect("/admin");
  if (user.role !== "student") redirect("/unauthorized");

  return (<Workspace user={{ firstName: user.firstName, role: user.role }}>{children}</Workspace>);
}
