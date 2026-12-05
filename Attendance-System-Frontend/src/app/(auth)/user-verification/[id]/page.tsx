"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useVerify } from "@/features/auth/hooks/useAuthApi";
import { useHydrated } from "@/features/auth/hooks/useHydrated";
import api from "@/config/axios";

export default function VerificationPage() {
  const { id } = useParams<{ id: string }>();
  const verification = useVerify();
  const ready = useHydrated();
  const [validationError, setValidationError] = useState("");
  const claim = useMutation({
    mutationFn: (credentials: { newPassword: string; currentPassword?: string }) => (
      api.post("/api/auth/claim-authorized", { token: id, ...credentials })
    ),
  });

  return (
    <main className="standalone-card">
      <h1>{verification.isSuccess ? "Email verified" : "Verify your email"}</h1>
      {claim.isSuccess ? (
        <p role="status">Membership confirmed. Sign in with your new password.</p>
      ) : verification.data?.claimBlocked ? (
        <p role="alert">{verification.data.claimBlocked}</p>
      ) : verification.data?.claimAvailable ? (
        <>
          <p>Your email is confirmed. Set a new password to claim your membership.</p>
          <form method="post" className="mt-5 space-y-4" onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const password = String(fields.get("password"));
            claim.reset();
            if (password !== fields.get("confirmation")) {
              setValidationError("The passwords must match.");
              return;
            }
            if (new TextEncoder().encode(password).length > 72) {
              setValidationError("Use a password of at most 72 bytes.");
              return;
            }
            setValidationError("");
            const currentPassword = fields.get("currentPassword");
            claim.mutate({ newPassword: password, ...(typeof currentPassword === "string" && { currentPassword }) });
          }}>
            {verification.data.requiresCurrentPassword && (
              <label className="block text-sm font-medium">Current password
                <input name="currentPassword" type="password" autoComplete="current-password" required
                  className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
              </label>
            )}
            <label className="block text-sm font-medium">New password
              <input name="password" type="password" autoComplete="new-password" minLength={8} required
                className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
            </label>
            <label className="block text-sm font-medium">Confirm new password
              <input name="confirmation" type="password" autoComplete="new-password" minLength={8} required
                className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
            </label>
            <button className="primary-link disabled:opacity-60" disabled={!ready || claim.isPending}>
              {claim.isPending ? "Confirming…" : "Claim membership"}
            </button>
            {(validationError || claim.error) && <p role="alert">{validationError || claim.error?.message}</p>}
          </form>
          {claim.isError && (
            <Link href="/un-verified" className="mt-4 inline-block text-sm font-semibold text-[var(--primary)]">
              Request a new link
            </Link>
          )}
        </>
      ) : verification.isSuccess ? (
        <p role="status">
          {verification.data?.pendingAccess
            ? "Your email is confirmed. Ask your Manager to authorize this email before you can access the attendance system."
            : verification.data?.role === "student" || verification.data?.role === "teacher"
              ? `Your ${verification.data.role} access is active. Sign in to continue.`
              : "Your email address is confirmed. Sign in to continue."}
        </p>
      ) : (
        <>
          <p>Confirm this link to finish setting up your attendance account.</p>
          <form
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              const password = String(new FormData(event.currentTarget).get("password"));
              verification.mutate({ token: id, ...(password && { password }) });
            }}
            className="mt-5 space-y-3"
          >
            <label className="block text-sm font-medium">Registration password
              <input name="password" type="password" autoComplete="current-password"
                className="mt-2 block w-full rounded-lg border border-[var(--border)] p-3" />
            </label>
            <p className="text-sm text-[var(--muted)]">Enter the password you signed up with, or the initial password provided by your Manager.</p>
            <button className="primary-link disabled:opacity-60" disabled={!ready || verification.isPending}>
              {verification.isPending ? "Verifying…" : "Confirm email address"}
            </button>
            {verification.error && <p role="alert">{verification.error.message}</p>}
          </form>
          {verification.isError && (
            <Link href="/un-verified" className="mt-4 inline-block text-sm font-semibold text-[var(--primary)]">
              Request a new link
            </Link>
          )}
        </>
      )}
      <div className="mt-5">
        <Link href="/login" className="text-sm font-semibold text-[var(--primary)]">Sign in</Link>
      </div>
    </main>
  );
}
