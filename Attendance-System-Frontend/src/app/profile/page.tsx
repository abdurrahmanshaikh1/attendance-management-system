import Workspace from "@/components/experience/Workspace";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ProfileForm from "@/features/auth/components/ProfileForm";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isVerified) redirect("/un-verified");
  const role = user.roles.includes("manager") ? "manager" : user.role;
  if (role !== "manager" && role !== "teacher" && role !== "student") redirect("/unauthorized");
  return <Workspace user={{ firstName: user.firstName, role, canOpenAdmin: user.roles.includes("admin") }}><ProfileForm user={user} /></Workspace>;
}
