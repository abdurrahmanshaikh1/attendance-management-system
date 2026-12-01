"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import api from "@/config/axios";
import { useHydrated } from "@/features/auth/hooks/useHydrated";

export default function ForgotPasswordPage() {
  const ready = useHydrated();
  const request = useMutation({
    mutationFn: (email: string) => api.post("/api/auth/forgot-password", { email }),
  });

  return (
    <main className="standalone-card">
      <h1>Forgot password</h1>
      {request.isSuccess ? (
        <p role="status">If your verified account matches this address, check your inbox for a reset link.</p>
      ) : (
        <form method="post" className="mt-5 space-y-4" onSubmit={(event) => {
          event.preventDefault();
          request.mutate(String(new FormData(event.currentTarget).get("email")));
        }}>
          <label className="block text-sm font-medium">
            Email address
            <input name="email" type="email" autoComplete="username" maxLength={254} required
              className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
          </label>
          <button className="primary-link disabled:opacity-60" disabled={!ready || request.isPending}>
            {request.isPending ? "Requesting…" : "Send reset link"}
          </button>
          {request.error && <p role="alert">{request.error.message}</p>}
        </form>
      )}
      <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[var(--primary)]">Back to sign in</Link>
    </main>
  );
}
