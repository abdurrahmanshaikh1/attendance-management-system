"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import type { User } from "@/lib/auth";
import api from "@/config/axios";
import ThemeToggle from "@/components/experience/ThemeToggle";
import FaceCapture from "./FaceCapture";

const input = "mt-1 block w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-[var(--foreground)]";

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
  const password = useMutation({
    mutationFn: (values: { currentPassword: string; newPassword: string }) => api.post("/api/auth/change-password", values),
    onSuccess: () => window.location.replace("/login?passwordChanged=1"),
  });
  const [passwordError, setPasswordError] = useState("");

  function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const currentPassword = String(form.get("currentPassword"));
    const newPassword = String(form.get("newPassword"));
    password.reset();
    if (newPassword !== form.get("confirmPassword")) {
      setPasswordError("The new passwords do not match.");
      return;
    }
    setPasswordError("");
    password.mutate({ currentPassword, newPassword });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fields = Object.fromEntries([...data].filter(([, value]) => String(value).trim()));
    profile.mutate(fields);
  }

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-5 text-[var(--foreground)] sm:p-8">
      <Link href={user.role === "student" ? "/" : `/${user.role}`} className="text-sm text-[var(--primary)] hover:underline">Back to dashboard</Link>
      <header><h1 className="text-3xl font-semibold">Profile & settings</h1><p className="panel-subtitle">{user.firstName} {user.lastName} ? {user.role}</p></header>
      <section className="experience-panel flex items-center justify-between"><div><h2>Appearance</h2><p className="panel-subtitle">Choose a light or dark workspace on this device.</p></div><ThemeToggle /></section>
      <form method="post" onSubmit={save} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <label className="block text-sm">Email <input type="email" value={user.email} readOnly className={input} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">First name <input name="firstName" required defaultValue={user.firstName} className={input} /></label>
          <label className="block text-sm">Last name <input name="lastName" required defaultValue={user.lastName} className={input} /></label>
        </div>
        <label className="block text-sm">Phone number <input type="tel" name="phoneNumber" defaultValue={user.phoneNumber} className={input} /></label>
        <button disabled={profile.isPending} className="rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-[var(--background)] disabled:opacity-50">Save profile</button>
        {profile.isSuccess && <p role="status" className="text-sm">Profile saved.</p>}
        {profile.error && <p role="alert" className="text-sm text-[var(--danger)]">{profile.error.message}</p>}
      </form>
      <form method="post" onSubmit={changePassword} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-xl font-semibold">Change password</h2>
        <p className="panel-subtitle">Changing your password signs you out on all devices.</p>
        <label className="block text-sm">Current password <input type="password" name="currentPassword" autoComplete="current-password" required className={input} /></label>
        <label className="block text-sm">New password <input type="password" name="newPassword" autoComplete="new-password" minLength={8} required className={input} /></label>
        <label className="block text-sm">Confirm new password <input type="password" name="confirmPassword" autoComplete="new-password" minLength={8} required className={input} /></label>
        <button disabled={password.isPending} className="rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-[var(--background)] disabled:opacity-50">{password.isPending ? "Changing password…" : "Change password"}</button>
        {(passwordError || password.error) && <p role="alert" className="text-sm text-[var(--danger)]">{passwordError || password.error?.message}</p>}
      </form>
      {user.role === "student" && !user.hasFaceDescriptor && !face.isSuccess && (
        <form method="post" onSubmit={(event) => {
          event.preventDefault();
          face.mutate(String(new FormData(event.currentTarget).get("password")));
        }} className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-xl font-semibold">Set up face verification</h2>
          <p className="text-sm text-[var(--muted)]">Capture your face and confirm your password to enable QR attendance.</p>
          <FaceCapture onCapture={setFaceDescriptor} />
          <label className="block text-sm">Current password <input type="password" name="password" required autoComplete="current-password" className={input} /></label>
          <button disabled={!faceDescriptor || face.isPending} className="rounded-lg bg-[var(--primary)] px-4 py-2 font-semibold text-[var(--background)] disabled:opacity-50">Enable face verification</button>
          {face.error && <p role="alert" className="text-sm text-[var(--danger)]">{face.error.message}</p>}
        </form>
      )}
      {face.isSuccess && <p role="status">Face verification is ready.</p>}
    </main>
  );
}
