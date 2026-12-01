"use client";

import { useQuery } from "@tanstack/react-query";
import api from "@/config/axios";

type Role = "manager" | "teacher" | "student";

async function loadUpdates(role: Role) {
  if (role === "student") {
    const { data } = await api.get<{ data: { recent: { name: string; status: string }[] } }>(
      "/api/attendance/dashboard",
    );
    return data.data.recent.slice(0, 3).map((record) => `${record.name} · Attendance marked ${record.status}`);
  }

  const endpoint = role === "manager" ? "pending" : "teacher";
  const { data } = await api.get<{ data: { type: string; status: string }[] }>(
    `/api/lecture/requests/${endpoint}`,
  );
  if (role === "manager") {
    const count = data.data.length;
    return count ? [`${count} lecture ${count === 1 ? "request needs" : "requests need"} review.`] : [];
  }
  return data.data.slice(0, 3).map((request) => `${request.type} lecture request · ${request.status}`);
}

export default function NotificationSummary({ role }: { role: Role }) {
  const updates = useQuery({ queryKey: ["campus-notifications", role], queryFn: () => loadUpdates(role) });
  if (updates.isPending) return <p role="status">Loading campus updates…</p>;
  if (updates.isError) return <p role="alert">Campus updates could not load.</p>;
  if (!updates.data.length) return <p>No recent updates.</p>;
  return (
    <ul className="space-y-2">
      {updates.data.map((update, index) => <li className="text-sm" key={index}>{update}</li>)}
    </ul>
  );
}
