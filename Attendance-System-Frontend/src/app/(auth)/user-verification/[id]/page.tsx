"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useVerify } from "@/features/auth/hooks/useAuthApi";
import { useHydrated } from "@/features/auth/hooks/useHydrated";

export default function VerificationPage() {
  const { id } = useParams<{ id: string }>();
  const verification = useVerify();
  const ready = useHydrated();

  return (
    <main className="standalone-card">
      <h1>{verification.isSuccess ? "Email verified" : "Verify your email"}</h1>
      {verification.isSuccess ? (
        <p role="status">Your email address is confirmed. Sign in to continue.</p>
      ) : (
        <>
          <p>Confirm this link to finish setting up your attendance account.</p>
          <form
            method="post"
            onSubmit={(event) => {
              event.preventDefault();
              verification.mutate(id);
            }}
            className="mt-5 space-y-3"
          >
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
