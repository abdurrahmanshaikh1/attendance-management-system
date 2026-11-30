import Logout from "@/features/auth/components/Logout";

export default function AdminPage() {
  return (
    <main className="standalone-card">
      <h1 className="text-2xl font-semibold">Admin account</h1>
      <p className="my-4">This role is reserved. Contact your manager for attendance operations.</p>
      <Logout />
    </main>
  );
}
