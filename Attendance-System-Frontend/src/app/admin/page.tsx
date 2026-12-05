import Link from "next/link";
import Logout from "@/features/auth/components/Logout";
import { getCurrentUser } from "@/lib/auth";

export default async function AdminPage() {
  const user = await getCurrentUser();
  const canOpenManager = user?.isVerified && user.roles.includes("manager") && user.roles.includes("admin");
  return (
    <main className="standalone-card">
      <h1 className="text-2xl font-semibold">Admin account</h1>
      {canOpenManager ? (
        <Link className="primary-link my-4" href="/manager">Open Manager workspace</Link>
      ) : (
        <p className="my-4">This role is reserved. Contact your manager for attendance operations.</p>
      )}
      <Logout />
    </main>
  );
}
