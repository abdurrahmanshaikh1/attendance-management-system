"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import type { User } from "@/lib/auth";
import api from "@/config/axios";
import FaceCapture from "./FaceCapture";

const input = "mt-1 block w-full rounded-lg border border-white/15 bg-[#152431] px-3 py-2.5 text-[#e9f2f5]";

export default function ProfileForm({ user }: { user: User }) {
  const router = useRouter();
  const [faceDescriptor, setFaceDescriptor] = useState<number[] | null>(null);
  const profile = useMutation({
    mutationFn: (values: Record<string, unknown>) => api.patch("/api/auth/updateuser", values),
    onSuccess: () => router.refresh(),
  });
  const face = useMutation({
    mutationFn: (password: string) => api.post("/api/auth/enroll-face", { password, faceDescriptor }),
    onSuccess: () => router.refresh(),
  });

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = Object.fromEntries([...data].filter(([, value]) => String(value).trim()));
    profile.mutate(fields);
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-5 text-[#e9f2f5] sm:p-8">
      <Link href={user.role === "student" ? "/" : `/${user.role}`} className="text-sm text-[#70e1cc] hover:underline">Back to dashboard</Link>
      <h1 className="text-3xl font-semibold">Profile</h1>
      <form onSubmit={save} className="space-y-4 rounded-2xl border border-white/10 bg-[#101c27] p-5">
        <label className="block text-sm">Email <input type="email" value={user.email} readOnly className={input} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">First name <input name="firstName" required defaultValue={user.firstName} className={input} /></label>
          <label className="block text-sm">Last name <input name="lastName" required defaultValue={user.lastName} className={input} /></label>
        </div>
        <label className="block text-sm">Phone number <input type="tel" name="phoneNumber" defaultValue={user.phoneNumber} className={input} /></label>
        <button disabled={profile.isPending} className="rounded-lg bg-[#70e1cc] px-4 py-2 font-semibold text-[#141022] disabled:opacity-50">Save profile</button>
        {profile.isSuccess && <p role="status" className="text-sm">Profile saved.</p>}
        {profile.error && <p role="alert" className="text-sm text-[#ff928e]">{profile.error.message}</p>}
      </form>
      {user.role === "student" && !user.hasFaceDescriptor && !face.isSuccess && (
        <form onSubmit={(event) => {
          event.preventDefault();
          face.mutate(String(new FormData(event.currentTarget).get("password")));
        }} className="space-y-4 rounded-2xl border border-white/10 bg-[#101c27] p-5">
          <h2 className="text-xl font-semibold">Set up face verification</h2>
          <p className="text-sm text-[#a3b5c2]">Capture your face and confirm your password to enable QR attendance.</p>
          <FaceCapture onCapture={setFaceDescriptor} />
          <label className="block text-sm">Current password <input type="password" name="password" required autoComplete="current-password" className={input} /></label>
          <button disabled={!faceDescriptor || face.isPending} className="rounded-lg bg-[#70e1cc] px-4 py-2 font-semibold text-[#141022] disabled:opacity-50">Enable face verification</button>
          {face.error && <p role="alert" className="text-sm text-[#ff928e]">{face.error.message}</p>}
        </form>
      )}
      {face.isSuccess && <p role="status">Face verification is ready.</p>}
    </main>
  );
}
