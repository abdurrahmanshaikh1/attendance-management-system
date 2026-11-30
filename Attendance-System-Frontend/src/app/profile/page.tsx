import Workspace from "@/components/experience/Workspace";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import ProfileForm from "@/features/auth/components/ProfileForm";

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.isVerified) redirect("/un-verified");
  if (user.role !== "manager" && user.role !== "teacher" && user.role !== "student") redirect("/unauthorized");
  return <Workspace user={{ firstName: user.firstName, role: user.role }}><ProfileForm user={user} /></Workspace>;
}
