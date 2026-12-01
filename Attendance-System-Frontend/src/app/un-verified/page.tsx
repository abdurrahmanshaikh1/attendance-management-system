"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import api from "@/config/axios";
import { useHydrated } from "@/features/auth/hooks/useHydrated";

export default function VerificationHelp() {
  const [status, setStatus] = useState("");
  const ready = useHydrated();
  const send = useMutation({
    mutationFn: (data: { email: string; password: string }) => api.post("/api/auth/resend-verification", data),
    onSuccess: () => setStatus("If your account still needs verification, a new link has been requested."),
    onError: (error) => setStatus(error.message),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setStatus("");
    send.mutate({ email: String(fields.get("email")), password: String(fields.get("password")) });
  }

  return (
    <main className="standalone-card">
      <h1 className="text-2xl font-semibold">Verify your email</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">Open the verification link in your inbox, or request a fresh link below.</p>
      <form method="post" onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Email
          <input name="email" type="email" autoComplete="username" required className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5" />
        </label>
        <label className="block text-sm font-medium">Password
          <input name="password" type="password" autoComplete="current-password" required className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5" />
        </label>
        <button disabled={!ready || send.isPending} className="rounded-lg bg-[#287d76] px-4 py-2.5 text-white disabled:opacity-60">
          {send.isPending ? "Requesting link…" : "Resend verification email"}
        </button>
        {status && <p role="status" className="text-sm">{status}</p>}
      </form>
      <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[var(--primary)]">Back to sign in</Link>
    </main>
  );
}
