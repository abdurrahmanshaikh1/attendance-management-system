"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import api from "@/config/axios";
import { useHydrated } from "@/features/auth/hooks/useHydrated";

export default function ResetPasswordPage() {
  const { token } = useParams<{ token: string }>();
  const ready = useHydrated();
  const [validationError, setValidationError] = useState("");
  const reset = useMutation({
    mutationFn: (newPassword: string) => api.post("/api/auth/reset-password", { token, newPassword }),
  });

  return (
    <main className="standalone-card">
      <h1>Reset password</h1>
      {reset.isSuccess ? (
        <p role="status">Password reset. Sign in with your new password.</p>
      ) : (
        <>
          <form method="post" className="mt-5 space-y-4" onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const password = String(fields.get("password"));
            reset.reset();
            if (password !== fields.get("confirmation")) {
              setValidationError("The passwords must match.");
              return;
            }
            if (new TextEncoder().encode(password).length > 72) {
              setValidationError("Use a password of at most 72 bytes.");
              return;
            }
            setValidationError("");
            reset.mutate(password);
          }}>
            <label className="block text-sm font-medium">
              New password
              <input name="password" type="password" autoComplete="new-password" required minLength={8}
                className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
            </label>
            <label className="block text-sm font-medium">
              Confirm new password
              <input name="confirmation" type="password" autoComplete="new-password" required minLength={8}
                className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
            </label>
            <button className="primary-link disabled:opacity-60" disabled={!ready || reset.isPending}>
              {reset.isPending ? "Saving…" : "Reset password"}
            </button>
            {(validationError || reset.error) && <p role="alert">{validationError || reset.error?.message}</p>}
          </form>
          {reset.isError && (
            <Link href="/forgot-password" className="mt-5 block text-sm font-semibold text-[var(--primary)]">Request a new link</Link>
          )}
        </>
      )}
      <Link href="/login" className="mt-5 inline-block text-sm font-semibold text-[var(--primary)]">Back to sign in</Link>
    </main>
  );
}
